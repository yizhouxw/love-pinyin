import { usePlaybackInterruption } from './use-playback-interruption';
import { useEffect, useRef, useState } from 'react';
import { shopRules, shopPrice, type ShopProduct } from '../domain/pinyin-shop';
import { ShopProductImage } from './shop-product-image';
import { ShopBasketVisual } from './shop-basket-visual';
import { ShopCheckoutAudio, type ShopCheckoutCue } from '../platform/audio/shop-checkout-audio';

export function useCheckout(basket: string[], guidanceEnabled: boolean, finish: () => void) {
  const [payment, setPayment] = useState<'cart' | 'counter' | '支付宝' | '微信' | 'paid'>('cart');
  const [checkoutAudio] = useState(() => new ShopCheckoutAudio());
  const paid = useRef(false);
  const [paymentAudioFailed, setPaymentAudioFailed] = useState(false);
  usePlaybackInterruption(() => checkoutAudio.stop());
  function playCheckoutGuide(name: ShopCheckoutCue) {
    checkoutAudio.stop();
    if (!guidanceEnabled) return;
    void checkoutAudio.play(name).catch(() => {});
  }
  function pay(method: '支付宝' | '微信') {
    if (payment !== 'counter' || !basket.length) return;
    setPayment(method);
    playCheckoutGuide('confirm-guide');
  }
  function completePayment() {
    if (paid.current || (payment !== '支付宝' && payment !== '微信')) return;
    paid.current = true;
    checkoutAudio.stop();
    void checkoutAudio
      .play(payment === '支付宝' ? 'alipay-receipt' : 'wechat-receipt')
      .catch(() => setPaymentAudioFailed(true));
    setPayment('paid');
    finish();
  }
  const cart = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (payment === '支付宝' || payment === '微信')
      cart.current?.querySelector<HTMLButtonElement>('.shop-phone')?.focus({ preventScroll: true });
    if (payment === 'paid')
      cart.current
        ?.querySelector<HTMLButtonElement>('.shop-checkout')
        ?.focus({ preventScroll: true });
  }, [payment]);

  function startCheckout() {
    setPayment('counter');
    playCheckoutGuide('checkout-guide');
  }
  return {
    cart,
    checkoutAudio,
    payment,
    setPayment,
    pay,
    completePayment,
    paymentAudioFailed,
    setPaymentAudioFailed,
    startCheckout,
  };
}
export function ShopCart({
  controls,
  finished,
  exit,
  products,
  basket,
  total,
  mock,
  manual,
  checkout,
}: {
  controls: ReturnType<typeof useCheckout>;
  finished: boolean;
  exit: () => void;
  products: readonly ShopProduct[];
  basket: string[];
  total: string;
  mock: boolean;
  manual: boolean;
  checkout: () => void;
}) {
  const {
    cart,
    checkoutAudio,
    payment,
    setPayment,
    pay,
    completePayment,
    paymentAudioFailed,
    setPaymentAudioFailed,
  } = controls;
  return (
    <dialog
      ref={cart}
      className="shop-basket"
      data-payment={payment}
      aria-label="我的购物车"
      onClose={() => checkoutAudio.stop()}
      onCancel={(event) => {
        if (finished) {
          event.preventDefault();
          exit();
        }
      }}
    >
      <div className="shop-register" aria-hidden="true">
        <ShopBasketVisual products={products.filter((p) => basket.includes(p.id))} />
        <div className="shop-terminal">
          <span>爱拼音 · 收银台</span>
          <strong>{total}</strong>
          <small>{payment === 'paid' ? '✓ 已收款' : '欢迎光临'}</small>
        </div>
      </div>
      <h2>
        我的购物车{' '}
        <span>
          {basket.length} / {shopRules.basketLimit} 件
        </span>
      </h2>
      {mock && <p className="shop-simulation">模拟购物清单 · 不是真实识别</p>}
      <div
        className="shop-basket-items"
        tabIndex={basket.length ? 0 : undefined}
        role="group"
        aria-label="购物清单"
      >
        {basket.length ? (
          <ul>
            {basket.map((id) => {
              const product = products.find((p) => p.id === id)!;
              return (
                <li key={id}>
                  <ShopProductImage product={product} />
                  <span>{product.name}</span>
                  <strong>{shopPrice(product.priceCents)}</strong>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="shop-empty">
            {mock
              ? '选好商品后，会模拟成功并自动入车。'
              : manual
                ? '读完并确认后，商品会来到这里。'
                : '读音匹配后，喜欢的商品会自动来到这里。'}
          </p>
        )}
      </div>
      <div className="shop-total">
        <span>{payment !== 'cart' || finished ? '结算总金额' : '合计'}</span>
        <strong>{total}</strong>
      </div>
      {payment === 'counter' && basket.length > 0 && (
        <div className="shop-payments" aria-label="选择模拟支付方式">
          <button onClick={() => pay('支付宝')}>支付宝 · 模拟付款</button>
          <button onClick={() => pay('微信')}>微信支付 · 模拟付款</button>
        </div>
      )}
      {(payment === '支付宝' || payment === '微信') && (
        <button className="shop-phone" onClick={completePayment}>
          <span>{payment} · 模拟收银</span>
          <strong>{total}</strong>
          <span>点击确认模拟付款 ✓</span>
        </button>
      )}
      {payment === 'paid' && <p role="status">✓ 模拟支付成功，已到账 {total}</p>}
      {paymentAudioFailed && (
        <button
          className="quiet"
          onClick={() => {
            void checkoutAudio
              .replay()
              .then(() => setPaymentAudioFailed(false))
              .catch(() => setPaymentAudioFailed(true));
          }}
        >
          🔊 重听到账提示
        </button>
      )}
      <button
        className="shop-checkout"
        hidden={!finished && payment !== 'cart'}
        onClick={finished ? exit : checkout}
      >
        {finished ? '休息，回游戏乐园 →' : payment === 'cart' ? '确认结算 →' : '请选择上方支付方式'}
      </button>
      {!finished && (
        <button
          className="quiet"
          onClick={() => {
            checkoutAudio.stop();
            setPayment('cart');
            cart.current?.close();
          }}
        >
          关闭购物车
        </button>
      )}
      <small>虚拟购物，没有真实购买或支付。</small>
    </dialog>
  );
}
