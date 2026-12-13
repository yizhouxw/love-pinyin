// Run from the repo root. iOS applies its own mask and requires an opaque, full-bleed icon.
import AppKit

let svg = try String(contentsOfFile: "public/play.svg", encoding: .utf8)
let square = svg.replacingOccurrences(of: #" rx="[^"]+""#, with: "", options: .regularExpression)
let image = NSImage(data: Data(square.utf8))!
let size = 1024
let bounds = CGRect(x: 0, y: 0, width: size, height: size)
let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                        space: CGColorSpace(name: CGColorSpace.sRGB)!,
                        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
image.draw(in: bounds)
let bitmap = NSBitmapImageRep(cgImage: context.makeImage()!)
let output = "deploy/ios/Assets.xcassets/PlayAppIcon.appiconset/PlayAppIcon.png"
try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: output))
