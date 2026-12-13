import { useRef, type ReactNode } from 'react';
import { listProgress, shoppingLists, type ShoppingList } from '../domain/pinyin-shop';
import { narration } from './labels';
import { ShopProductImage } from './shop-product-image';
import './shop-missions.css';

type Props = {
  basket: string[];
  active: ShoppingList | null;
  disabled: boolean;
  feedback: string;
  playingId: string | null;
  failed: boolean;
  onOpen: () => void;
  onSelect: (list: ShoppingList | null) => void;
  onSpeak: (id: string) => void;
  children: ReactNode;
};

export function ShopMissions({
  basket,
  active,
  disabled,
  feedback,
  playingId,
  failed,
  onOpen,
  onSelect,
  onSpeak,
  children,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const done = active && listProgress(active, basket).complete;
  const customerVoice = done ? 'ui-shop_list_done' : active?.voiceId;
  function select(list: ShoppingList | null) {
    dialog.current?.close();
    onSelect(list);
  }
  return (
    <div className="shop-aisles">
      <button
        className="shop-mission-open"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-label="购物任务"
        onClick={() => {
          onOpen();
          dialog.current?.showModal();
        }}
      >
        <span aria-hidden="true">{active?.icon ?? '📋'}</span>
        {active ? '换任务' : '购物任务'}
      </button>
      <dialog ref={dialog} className="shop-missions" aria-label="选择购物任务">
        <header>
          <strong>想帮谁买东西？</strong>
          <button
            className="quiet"
            aria-label="关闭购物任务"
            onClick={() => dialog.current?.close()}
          >
            ✕
          </button>
        </header>
        {shoppingLists.map((list) => {
          const { complete, available } = listProgress(list, basket);
          return (
            <button
              key={list.voiceId}
              className="shop-mission-pick"
              disabled={!available}
              aria-label={list.title}
              aria-pressed={active === list}
              onClick={() => select(list)}
            >
              <span aria-hidden="true">{list.icon}</span>
              <span>
                {list.title}
                <small>
                  {complete
                    ? '✓ 已买齐'
                    : !available
                      ? '购物车放不下啦'
                      : list.requested.map((p) => p.name).join('、')}
                </small>
              </span>
              {list.requested.map((product) => (
                <ShopProductImage key={product.id} product={product} />
              ))}
            </button>
          );
        })}
        <button className="quiet" onClick={() => select(null)}>
          自由购物
        </button>
      </dialog>
      {active && customerVoice ? (
        <section className="shop-mission" aria-label={active.title}>
          <div className="shop-mission-items">
            {active.requested.map((product) => (
              <span key={product.id} data-collected={basket.includes(product.id)}>
                <ShopProductImage product={product} />
                {product.name}
                {basket.includes(product.id) && ' ✓'}
              </span>
            ))}
          </div>
          <div className="shop-dialogue">
            <button
              disabled={disabled}
              aria-label={`听${active.customer}说`}
              aria-pressed={playingId === customerVoice}
              onClick={() => onSpeak(customerVoice)}
            >
              🔊 {active.customer}
            </button>
            <button
              disabled={disabled}
              aria-label="听示范回答"
              aria-pressed={playingId === 'ui-shop_list_reply'}
              onClick={() => onSpeak('ui-shop_list_reply')}
            >
              🔊 {narration.ui.shop_list_reply!.text}
            </button>
          </div>
          <p role="status">
            {failed
              ? '声音没响，请点喇叭再听。'
              : done
                ? narration.ui.shop_list_done!.text
                : feedback === 'list_again'
                  ? narration.ui.shop_list_again!.text
                  : active.title}
          </p>
        </section>
      ) : (
        children
      )}
    </div>
  );
}
