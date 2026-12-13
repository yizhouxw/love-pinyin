# 学习应用体验走查与回归

2026-12-13 · [SPEC-028](../specs/SPEC-028-learning-foundation.md) · [ADR-0046](../adr/0046-learning-foundation.md)

## 从使用路径找问题

用独立家庭档案连接真实服务，走查首页、听课、书写、课堂作答、拼音目录与跟读、词语与听写、古诗、游戏乐园和家长管理。采集 320×568、390×844、667×375 和 1100×800 的布局。浏览器尺寸用于复现排版，不代表手机真机或儿童使用结果。

| 使用动作                       | 发现与处理                                                                              | 回归证据                                                                        |
| ------------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 家长先设置，孩子访客体验后退出 | 访客曾写入家庭语音开关。独立临时偏好，退出清理                                          | CORE-01 验证刷新和重新进入，READ-06 检查家庭默认值变化                          |
| 词语切到没有听写的课           | 横屏选课按钮曾挤至 30px，仍播放听写指令。空状态独占一行，可回拼读或进入下一堂有听写的课 | UX-01/02 四种尺寸展开、取消和继续练习。WORD-04 在有任务的课检查真声             |
| 玩游戏、听题、点逐笔观察       | 乐园标题在窄屏被夹成多行，部分热区仅 24～46px。标题独立成行，相关控件至少 48px          | UX-03 检查宽度、标题行数和触摸目标，PHONE-01/02 检查主操作首屏可见              |
| 读古诗和听解读                 | 原解读不便停止。再点停止，离开时清理整诗和单句；长诗双列把解读放在行内                  | CORE-03 注入失败后重试和中断。POEM-04 遍历所有篇目检查字格和末行                |
| 连读、切小节、设置间隔         | 合并播放循环，取消后拦截过期结果。只保留快捷面板内编辑，放弃草稿和应用时恢复焦点        | DAILY-07/09/11、READ-01/05/06/07 使用真实音频事件、材料目录和显式的设置开合操作 |

## 复跑

在独立工作区准备锁定依赖、标准音与两套练习材料。常规门禁执行 `npm run verify:all` 与 `npm run validate:release`。实时服务测试默认串行，有余量时可用 `LP_LIVE_PARALLEL=1 npm run verify:all` 让独立端口和独立临时档案的用例使用 4 个 worker。共享真机、系统音频设备和安装仍串行。

下列命令用于改动后快速定位。先构建一次，同一工作区运行期间保持 dist 不变。截图在对应 Playwright 结果目录中。浏览时检查题目和主按钮、音节与字格、设置有无挡住当前任务。可滚动目录允许屏幕外有未选项目，当前选择应能滚入视口。

```sh
npm run build
LP_CAPTURE_UX=1 node_modules/.bin/playwright test -c config/playwright.live.config.ts learning-foundation.spec.ts
node_modules/.bin/playwright test -c config/playwright.product.config.ts daily-follow-wait daily-navigation daily-section-navigation sentence-modes reading-enrichment game-home
```

Mac 验证时用独立档案，分别保存两套词语标记、播放选择、游戏参数及诗篇，重开并确认端口改变后仍然恢复。检查桥接拒绝未知键和超限值。不能以浏览器模拟的桥接代替 WebKit。正式档案不写入测试成绩。旧版设备偏好不做迁移。

工程用例不能证明真实扬声器听感、儿童是否听懂、操作是否有趣、移动设备系统中断或家庭局域网断网恢复。上述项目继续按设备与家庭使用情况独立记录。

## 第二轮 · 教学工作流

验收以 [SPEC-028](../specs/SPEC-028-learning-foundation.md) 和 [ADR-0047](../adr/0047-teaching-boundaries.md) 为准。下面的两个用例进入 `npm run verify:all` 的真实服务阶段，使用独立档案、真实课程及本地音频。复跑时先准备标准音并完成构建。

```sh
npm run build
LP_CAPTURE_UX=1 node_modules/.bin/playwright test -c config/playwright.live.config.ts teaching-audit continuous-learning
node_modules/.bin/playwright test -c config/playwright.product.config.ts game-clock-network game-zone game-start writing-playback answer-readiness
```

| 验收项     | 本轮处理与证据                                                                                                                                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STORE-01   | 直读、拼读分模块保留。访客退出不清除家庭游戏视图。原生教材切换必须写入成功才重载。用 device-scope、mac-playback 和 WORD-03 验证隔离、原生回执和存储拒绝。                                                                                                                       |
| SOUND-01   | 课堂提示使用可取消队列，古诗短句和模拟结算使用共享播放器，长音频由原生控件保留拖动。选课、选篇时停止旧音频。验证播放替换、过期请求、页面离开与原生中断事件。事件注入只证明处理逻辑。                                                                                            |
| MODULE-01  | useClassroom 负责载入和刷新，useExercise 负责题目、听音门禁和首次提交，useLessonNavigation 管理课堂定位。目录和跟读工作区分开，useDailySession 保留连读与采音。家庭数据、购物车和场景绘制各有独立组件。                                                                         |
| UI-01      | 使用 [教学控件规范](teaching-controls.md)。在 Chromium 和 WebKit 检查弹窗关闭、课程选择、家长选课、游戏操作和小卖部。扩大热区后另外检查满购物车、窄屏收银及两种模拟结算，防止滚动遮挡。                                                                                         |
| AUDIT-01   | 24 个状态 × 4 种尺寸 × 2 个引擎。检查配对、首页、古诗与遮文、三类选材弹窗、拼音目录与跟读、词语拼读、听写空课与有题课、揭晓、阅读、乐园、四个游戏、小卖部、家长管理、课堂、书写及作答。逐屏检查可见按钮、摘要和选择框大小、页面横向溢出、未处理脚本错误。允许目录内部横向滚动。 |
| JOURNEY-01 | 连续在词语、古诗和拼音之间切换，保存练习标记、切换拼读、旋转、关闭弹窗并检查焦点，重启实际服务后在同一浏览器新页面确认标记、偏好和零误记。RECOVERY-01 另验已提交与待确认首答。游戏恢复时按 REDESIGN-07 显式开始，按 ACTION-03 检查失手后可继续、无误记。                        |
| LAB-01     | 单列 pronunciation-research CI 作业。研究编译器用教材音频 ID 重建目标，核对原有 649 项。教学服务禁止引入实验代码或训练依赖，Mac 打包检查排除研究目录。匹配研究与测试不作为儿童发音准确度证据。                                                                                  |

### 研究环境

研究验证独立于产品安装，使用原锁定的 scikit-learn 1.9.1 作为高斯混合模型对照。测试不加载家庭录音或开启模型下载。

```sh
uv sync --project tools/pinyin-matcher --locked --group dev
tools/pinyin-matcher/.venv/bin/python -m pinyin_matcher.compile_targets --check
tools/pinyin-matcher/.venv/bin/python -m pytest tests/matcher -q
```

这些走查覆盖主要操作状态，未穷举每一个题目、每一种游戏路线或儿童使用行为。真实设备仍要验证系统返回与音频中断、触控、扬声器、家庭局域网切换和孩子能否独立完成。
