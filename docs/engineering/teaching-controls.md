# 教学控件规范

新增教学页时优先使用 [teaching-controls.tsx](../../src/app/teaching-controls.tsx)，并给 [体验走查](../../tests/e2e-live/teaching-audit.spec.ts) 增加入口或状态。

- `TeachingHeader` 先放返回首页，再放标题或当前教材，最后放帮助和设置。页面已有主标题时保留原有层级。退出后焦点回到入口，课程目录进入的课回到原课程。
- `CourseNavigation` 从同一份材料列表生成前后按钮，中间用 `PracticeCoursePicker` 直接选择。边界禁用，禁止循环跳转。弹窗先定位当前项，Escape 或点击关闭后恢复焦点，选择期间停止旧练习。
- `PracticeSettings` 共用语音引导和间隔，具体材料按需提供拼读、逐字读或图例。快捷开关即时生效，间隔草稿只有确认后写入。采音及识别期间不能修改会破坏当前操作的设置。
- 触摸目标使用 `--touch-target`，至少 48 × 48 CSS 像素。文字增大允许换行。保留键盘焦点环和点击等价操作，避免用缩小按钮解决窄屏拥挤。可滚动目录保持已选项可见。
- 教学字形使用 `--teaching-font` 和 `--pinyin-font`。拼音与汉字对齐，声调上方留足空间。应用字号随用户缩放。复用 `PinyinText`、`PhoneticText` 和 `ReadingModeControl`，不在页面重写教学内容。
- 儿童题目使用可重听语音，必要标准音完成后才能作答。进行中用可见提示和 `aria-pressed` 表示状态，失败提供重试或跳过。普通反馈使用 `role="status"`，需要立即处理的失败使用 `role="alert"`。播放、采音或识别失败不改变首答。
- React 页面通过平台接口读写设置和播放声音。长音频注册原生控件，短音频使用共享播放器，连续播放使用可取消队列。页面离开、系统打断和切换任务后均不恢复旧播放。

验收时覆盖 320×568、390×844、667×375、1100×800。按[走查与回归](learning-foundation-acceptance.md)复跑，另行记录真机观察。
