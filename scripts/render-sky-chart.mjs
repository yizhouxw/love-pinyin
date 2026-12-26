// node scripts/render-sky-chart.mjs [output directory]
// Bake the flight models once for the offline map. No extra WebGL contexts on device.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const directory = resolve(process.argv[2] ?? 'src/sky/atlas');
await mkdir(directory, { recursive: true });
const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-sky-chart',
  server: { host: '127.0.0.1', port: 0, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  await server.listen();
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') console.error(message.text());
    });
    await page.route('**/atlas.html', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    );
    await page.goto(server.resolvedUrls.local[0] + 'atlas.html');
    await page.exposeFunction('save', (name, data) =>
      writeFile(resolve(directory, name + '.webp'), Buffer.from(data.split(',')[1], 'base64')),
    );
    await page.evaluate(async () => {
      const T = await import('/node_modules/three/build/three.module.js');
      const { makeIsland } = await import('/src/sky/islands.ts');
      const { makePilot } = await import('/src/sky/models.ts');
      const { isles } = await import('/src/sky/course.ts');
      const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
      const scene = new T.Scene();
      const camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 50);
      const sun = new T.DirectionalLight(0xffedcf, 3.05);
      sun.position.set(-6, 8, 4);
      sun.castShadow = true;
      Object.assign(sun.shadow.camera, {
        left: -5,
        right: 5,
        top: 5,
        bottom: -5,
        near: 1,
        far: 22,
      });
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.normalBias = 0.012;
      sun.shadow.bias = -0.00012;
      const edge = new T.DirectionalLight(0xffebc9, 1.5);
      edge.position.set(3, 4, -6);
      scene.add(sun, edge, new T.HemisphereLight(0xe6f3ff, 0xb4a4bf, 1.44));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      const n = 1536;
      renderer.setSize(n, n);
      const copy = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      copy.canvas.width = copy.canvas.height = n;
      // Fit to the projected silhouette, including the blades, flags and water spray.
      async function portrait(model, name, size) {
        model.traverse((o) => {
          if (o.isMesh && !o.material.transparent && !o.material.isShaderMaterial)
            o.castShadow = o.receiveShadow = true;
        });
        scene.add(model);
        renderer.render(scene, camera);
        copy.clearRect(0, 0, n, n);
        copy.drawImage(renderer.domElement, 0, 0);
        const { data } = copy.getImageData(0, 0, n, n);
        let left = n,
          top = n,
          right = 0,
          bottom = 0;
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) {
            if (data[(y * n + x) * 4 + 3] < 20) continue;
            left = Math.min(x, left);
            right = Math.max(x, right);
            top = Math.min(y, top);
            bottom = Math.max(y, bottom);
          }
        if (left >= right || left === 0 || top === 0 || right === n - 1 || bottom === n - 1)
          throw new Error('Empty or clipped model: ' + name);
        const extent = Math.max(right - left, bottom - top) + 12;
        const out = document.createElement('canvas').getContext('2d');
        out.canvas.width = out.canvas.height = size;
        out.imageSmoothingQuality = 'high';
        out.drawImage(
          copy.canvas,
          (left + right - extent) / 2,
          (top + bottom - extent) / 2,
          extent,
          extent,
          0,
          0,
          size,
          size,
        );
        await window.save(name, out.canvas.toDataURL('image/webp', 0.94));
        scene.remove(model);
      }
      camera.position.set(-4, 6.5, 16);
      camera.lookAt(0, 0, 0);
      for (const [index, { theme }] of isles.entries()) {
        await portrait(makeIsland(theme, 0, index).root, 'island-' + index, 416);
      }
      const pilot = makePilot();
      pilot.root.rotation.set(0.07, -2.43, 0.16, 'ZXY');
      pilot.animate(0.19, 0, 0, false);
      camera.position.set(0, 3, 12);
      camera.lookAt(0, 0, 0);
      await portrait(pilot.root, 'pilot', 192);
      const { cloudBank, cumulus } = await import('/src/sky/atmosphere.ts');
      const banks = [cumulus(718), cumulus(1023)];
      const sky = new T.Scene();
      const horizon = new T.PerspectiveCamera(48, 1, 0.1, 40);
      horizon.position.z = 9;
      renderer.setSize(1280, 1280);
      // Leave the flight path clear, with a ring of cloud banks at the edge.
      for (const [i, [x, y, scale]] of [
        [-3, 3.45, 0.55],
        [0.9, 3.8, 0.61],
        [4, 3, 0.7],
        [-3.6, 1.8, 0.58],
        [4.2, 0.35, 0.47],
        [-3.8, -1.98, 0.73],
        [4.2, -2.2, 0.85],
        [-3.5, -3.4, 0.84],
        [1.4, -3.5, 0.86],
      ].entries()) {
        const cloud = cloudBank(banks[i % 2], i * 0.48);
        cloud.position.set(x, y, i * 0.02);
        cloud.scale.setScalar(scale);
        sky.add(cloud);
      }
      renderer.render(sky, horizon);
      await window.save('clouds', renderer.domElement.toDataURL('image/webp', 0.87));
      renderer.dispose();
    });
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
