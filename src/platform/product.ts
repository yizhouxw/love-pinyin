/** Selected by the entry document, never by a learner-controlled hash. */
export const playPinyin =
  typeof document !== 'undefined' && document.documentElement.dataset.product === 'play';
export const productName = playPinyin ? '拼音游戏' : '爱拼音';
