# 指定拼音跟读的前置诊断

2026-12-13 · [SPEC-027](../specs/SPEC-027-offline-pronunciation.md) / [ADR-0045](../adr/0045-target-pronunciation.md) · 基线 `da6d0f8`。仅用已安装的两套示范和本地锁定模型。没有用麦克风、儿童声音、家庭数据库或封存盲测，也没有训练新权重。

**结论**。有三类独立问题。题目可能播了五步却只验三步。汉字转写能漏掉实际调序。即使直接用声学证据，强迫模型在少数读法中选择也会错收题外音。先把任务表示统一，再评测有拒判能力的序列模型。

## 题目、示范和识别请求

读实际目录并调用 [spellingPlan](../../src/domain/pinyin-spelling.ts)。[旧版天天练](../../content/daily-reading.json) 785 条含单音 492、辨音 45、预拆拼读 12、词语 215、句子 21。[新版](../../server/materials.py)投影 227 条，包括单音 185、两音 42。这些是条目数，不能当作独立录音数。

- 旧版的 12 条预拆拼读全部会在拼读模式重复拆末项。例 `day-06-s3-i2` 的题目为 j－ü－ju，程序排出 `daily-j`、`daily-v1`、`audio-initial-j`、`spelling-final-v1`、`daily-ju1` 五段。三拼 j－i－a－jia 从四步变七段。
- 另有 282/492 个单音、19/45 个辨音条目在拼读模式增加步骤，本来就需要与直读区分。[播放入口和识别入口](../../src/app/daily-reading.tsx)分别按模式生成示范、按原始条目 ID 或音节列表进行识别。后者不知道是直读还是分步。
- 旧版 `daily-j` 和 `daily-ji1` 的摘要完全相同，q、x 也有相同情况。j－i－ji 等三条倒序后整段 PCM 没有改变。即便更换模型也不能凭声音辨别这些等价顺序。

## 54 题和变体的本机实验

按题面登记的 `audioIds` 顺序拼接授权片段。**没有运行浏览器播放或复刻上述重复拆分。** 正序、去掉首段、重复首段各 54 次，倒序 53 次（mā mā 两个 ID 相同）。共有 215 个查询、208 个不同的 WAV。三条倒序与同题正序声音完全相同，保留原始记录但不作负例。有效 212 个查询，54 个正序 WAV 和 156 个不同的变体 WAV，二者有两个 WAV 交集（yī yú 与 yú yī 互为倒序）。不把多个查询当多个独立说话人。

| 测试                       | 场景       | 现有 Qwen 音节对照 | 仅改写法的离线重算 | 声学路径小实验 |
| -------------------------- | ---------- | -----------------: | -----------------: | -------------: |
| 正序被判为原题，越多越好   | 分步 12 条 |               0/12 |              10/12 |           9/12 |
| 同上                       | 两音 42 条 |              28/42 |              31/42 |          37/42 |
| 错序仍被判为原题，越少越好 | 分步倒序   |                0/9 |                0/9 |            0/9 |
| 同上                       | 两音倒序   |               4/41 |               7/41 |           0/41 |
| 缺首段仍被判为原题         | 两组       |               0/54 |               0/54 |           2/54 |
| 多首段仍被判为原题         | 两组       |               0/54 |               0/54 |           0/54 |

表中前两列方法只比较声韵。第三种只在已列出的变体中排序，未校准。三者任务信息不同，表格用于定位失败，不能据此宣布新模型达标。以未校正相关性的 Wilson 95% 区间为例，9/12 为 46.8%～91.1%，37/42 为 75.0%～94.8%。标准音重复和拼接停顿进一步限制外推。

- **拼写映射对照**。实际运行 [Qwen 适配器](../../server/qwen_recognition.py) 后保留转写，用相同 [match_transcript](../../server/reading_recognition.py) 重放，仅把独立 i、u、ü、üe 的期望基底映射为 yi、wu、yu、yue。原来即放行调序颠倒的 ā à、ó ǒ、ē è、ér ěr，重算后再增加 í ì、ú ù、ǘ ǜ。读音等价必须保留，调序须用录音判。别名只作反事实实验，未修改生产行为。
- **声学路径**。同一段完整录音，帧模型不接收目标，比较正序、缺首段、多首段、倒序，等价路径合并。模型没有获得切片时间。分步变体中正确选出缺读 9/12、多读 12/12、倒序 8/9。两音分别为 40/42、40/42、36/41。错把缺首段听成完整的两题是 q－ü－qu 和 bā pā。正序 j－ü－ju、q－ü－qu、x－ü－xu 均误选“多首段”。没有放行某个错音并不说明能教孩子怎么改。
- **扩大竞争范围**。在 7 组同基底异调题的正序和倒序中，允许两个位置各自由选择四声，16 种组合取第一，仅 9/14 恢复实际调序。在其余 34 组不同音的双向录音中，允许两位置各自选题中任一音，59/68 恢复完整组合。bā / pā、lín / líng 和 jīn / jīng 仍易混。
- **同一录音换题**。将每条两音正序送给目录中的下一题，末题回到第一题。只比较下一题的三到四种路径时，6/42 错选为该题正序（14.3%，描述性区间 6.7%～27.8%），包括 bā pā 被当成 mā mā。合并两音题全部 163 条不同候选路径后，错选下一题降到 0/42，但原读法本身就在集合中。即使排除原读法，错选下一题也是 0/42，却仍总会选出某个读法。后续必须有独立题外音、噪声和拒判测试，不能让强选的第一名直接反馈给儿童。

## 复算口径

[逐项诊断记录](target-reading-diagnostic.json)只含任务、目录 ID、片段排列、WAV 摘要、两个音节匹配结果和声学第一名。无录音、转写、设备或儿童资料。候选仅用于本地诊断，权重不随仓库发布。

1. 按 [daily_reading.load](../../server/daily_reading.py) 选 `kind=spelling`，按 `materials.original_content()[0]["daily"]` 选两个音节的条目。分别从 `daily_reading.registered` 与 `materials.standard_manifest()["clips"]` 核对摘要。FFmpeg 4.4 转 16 kHz 单声道 s16le，不做裁剪和增益，段间 120 ms 零值，首尾各 250 ms 零值，用 Python 3.12 wave 写 PCM16 内存 WAV。按行校验 SHA。正序为 all，删除第一段为 drop，在开头追加第一段为 extra，全部倒置为 reverse。
2. 在项目锁定环境用已安装、摘要通过的 [Qwen 固定版](../../content/qwen-asr.json) 调用 `recognize(item_id, wav_bytes)`。在转写结果上做上面的拼写映射对照。该对照没有把题目给转写模型。
3. 帧实验采用[已审计的 Charsiu 中文模型](pretrained-matcher-model-audit.md)研究导出，`tools/pinyin-pretrained/uv.lock` 中 ORT 1.31.0 CPU，两线程，单条 PCM 除以 32768 后减均值再除以 `sqrt(var + 1e-7)`，取全段 `phone` logits。以 pypinyin 0.55.0 strict 拆音，依 Charsiu 词表处理舌尖韵母、ü、uei、uen。仅这批预拆样本的 j/q/x 呼读用 ji/qi/xi，未标调处按此批实际一声示范建路径。
4. 每个候选的首尾和音节间允许静音，前后相同音素跨音节时要求中间静音。声母至少一帧，带调韵母至少三帧。动态规划取覆盖全部帧的最大逐帧 logits 和，允许停留或前进一步、可跳过可选静音，无其他转移奖励。取分数最高的候选，平局不算命中。这里用的是帧分类器，未将其当作 CTC。静音条件仅适合本次拼接诊断，连续语流必须另验边界。
5. 以下纯标准库命令重算主表各行。null 表示等价倒序，跳过这三次，将两组的 drop、extra 分别相加即主表后两行。

```sh
python3 - <<'PY'
from collections import defaultdict
import json
from pathlib import Path

counts = defaultdict(lambda: [0, 0, 0, 0])
rows = json.loads(Path("docs/research/target-reading-diagnostic.json").read_text())["rows"]
for task, item, order, digest, current, alias, top in rows:
    if top is None:
        continue
    values = counts[task, order]
    values[0] += 1
    values[1] += current == "matched"
    values[2] += alias == "matched"
    values[3] += top == "all"
for label, values in counts.items():
    print(label, values)
PY
```
