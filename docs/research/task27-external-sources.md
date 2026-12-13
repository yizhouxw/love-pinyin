# SPEC-027 · 普通话训练语料的可用范围

2026-12-13。对应 [SPEC-027](../specs/SPEC-027-offline-pronunciation.md) 和 [ADR-0045](../adr/0045-target-pronunciation.md) 的数据实验。此次外部核验只读发布说明、论文、代码和公开索引，未接触儿童音频，未登录、申请或发送邮件。下列数量是各来源的规模，实际训练数量以本地实验清单为准。

**当前可以开始普通话声学训练。儿童拼读与纠错验收仍缺数据。** 已核对的材料中，没有一套可直接用于本项目且同时覆盖一年级儿童、教材呼读、分步合读、自然错读和同音类内偏差的语料。优先申请 UY/CH-CHILD-MA 用于研究自然错读，同时单独准备教材任务的授权采集。

## 可用于有限实验的来源

- [AISHELL-3，OpenSLR 93](https://www.openslr.org/93/) 按 Apache-2.0 发布，约 85 小时，含字和拼音转写。可从训练分区按人抽取，学习语流中的声韵调和顺序。转写未逐项标注错误严重度。把语流切成单字不能代表独立呼读。
- [OMPAL 作者仓库](https://github.com/phantomhsieh/OMPAL-corpus) 按 CC BY 4.0 发布，使用时保留署名、许可和修改说明。46 位法语母语学习者的 1,768 条及 3 位普通话母语者的 82 条有专家评分。依照[本地标注核验](target-pronunciation-pretrained-data-audit.md)，只用允许的训练部分学习某个分量是否偏离。评分票无法还原实读替代音、精确起止时间或儿童规范性。五折的训练部分相互重叠，不得串联计数，也不得打开历史封存集。
- 真人孤立音节可逐文件补充。例如 Shtooka 的 [bā](https://commons.wikimedia.org/wiki/File:Zh-b%C4%81.ogg) 署名 Wei Gao、Vion Nicolas，CC BY 2.0 France。[此前逐文件核验](target-pronunciation-pretrained-data-audit.md)中的 [bá](https://commons.wikimedia.org/w/index.php?title=File:Zh-b%C3%A1.ogg&oldid=963095645) 属于另一位说话人和另一许可 CC BY-SA 3.0 US。保留每条的版本、来源、署名和各自许可，独立处理衍生使用。这两条只能做发音对照，不能据此判断模型学会区分一声与二声，声音来源本身就能区分它们。

## 最接近自然错读的儿童语料

[UY/CH-CHILD 原版发布页](http://child.cslt.org/html/UY_CH-CHILD.html) 列 106 名 4–8 岁维吾尔语母语儿童的 29,061 条普通话二语录音。[原论文](https://www.isca-archive.org/interspeech_2024/nijat24_interspeech.pdf)标注目标和实读的声母、韵母、声调，`*` 表示该项无法确定。获得许可后，保留可判分量，屏蔽未知分量，不将未知归入正确或错误。

[UY/CH-CHILD-MA 发布页](http://child.cslt.org/html/UY_CH-CHILD-MA.html) 列 24,958 条 1–3 字材料，年龄范围写为 4–12 岁。提供目标与实读拼音、音素对错、集体标注及三位独立标注者的结果。适合研究标注分歧、替代音与拒判。两个页面的年龄范围不同，须按实际交付版本确认。MA 基于原版扩展，禁止直接相加，先按说话人与原录音关联去重，再统一划分。独立标注者投票分歧不能直接当成“送气稍弱”等偏差程度。

两页均通过 HTTP 读到，HTTPS 访问未成功。下载说明要求向王东教授邮件申请，面向高校和科研机构的研究用途。许可段提到个人免费，同时明确禁止商用。MA 还要求未经书面许可不得再分发，不得识别或联系说话人。个人项目能否取得、训练模型以及将派生权重用于离线家庭应用须分别书面确认。**当前未获授权，训练与验收均未纳入。** 请向发布方索取安全传输方式与校验值。

### 可复核的公开索引

[作者的研究代码](https://github.com/Darlig/md_asr_joint/tree/40b158b103f205873af4594851e2de815efcf737/resource/uych_release)中，原版 `datalist_uych_release_nostar_md.jsonl` 的 SHA-256 为 `c1e727a5309651f76447043650fa4b02e3d2689292b7f53efc60eaa39a4f5d8b`。按[作者转换规则](https://github.com/Darlig/md_asr_joint/blob/40b158b103f205873af4594851e2de815efcf737/convert_human_label_json_into_datalist_mdd.py)和[拆分脚本](https://github.com/Darlig/md_asr_joint/blob/40b158b103f205873af4594851e2de815efcf737/make_cross_valid_data.py)只做内存聚合，逐行计数 23,846，按 `int(key[1:4])` 去重有 105 个说话人组，至少一个 `md_label` 值为 1 的有 3,728 行。这是筛选后的索引规模，不能当作研究组原始总量、独立错误类别数或本项目已取得的录音数。[论文的十折研究](https://www.mdpi.com/2076-3417/16/7/3311)只供拆分设计参考。不能把交叉验证中见过的说话人再当独立盲测。

## 其他儿童候选

- [ChildMandarin 项目](https://github.com/flageval-baai/ChildMandarin)有 397 名 3–5 岁儿童的 40,913 条日常交流，训练、开发、测试分别为 317、39、41 人。[数据页](https://huggingface.co/datasets/BAAI/ChildMandarin)标示 CC BY-NC-SA 4.0，须登录并同意共享账号信息等条件。获准后可评估儿童语音的声学迁移，只用训练分区。字级转写没有声韵调实读、拼读步骤或偏差标注。
- [SingaKids-Mandarin 论文](https://www.isca-archive.org/interspeech_2016/chen16g_interspeech.html)报告新加坡 7–12 岁儿童 255 人、79,843 条，含音节最小对立组、声调和熟练度标注。未确认适用于本项目的直接下载地址和训练许可。最小对立组也无法说明是否按本课顺序读完每一步。

## 需要独立采集的任务

按教材同题分别采集直读、分步和连读。比如 j－ü－ju 的完整拼读、漏前两步和只读 ju 的直读应按各自任务标注。先取得独立的监护人研究授权，不回收家庭日常跟读。记录实读步骤及时间、可接受变体、漏读和重复、声韵调、规范性与无法判断项。自然错读、刻意替读、对同一录音换题和合成样本分开统计。留出说话人、原录音及其所有衍生版本，按任务和纠错类别检查 [SPEC-027 的样本量和质量要求](../specs/SPEC-027-offline-pronunciation.md#如何判定质量)。

## 申请草稿（未发送）

> 王老师您好！我在做个人非商业教育项目“爱拼音”，希望申请 UY/CH-CHILD-MA，用于 Mac Studio 本地离线训练和验证普通话声韵调错读检测。请问个人研究者能否申请？若可以，烦请提供授权流程、数据版本、去标识的说话人分组、目标及实读标注说明、安全下载方式和校验值。我们不会上传或再分发原录音和逐条标注，也不会识别或联系说话人。另请分别确认能否保留本地训练权重、在家庭离线应用中使用、随免费应用分发权重，以及署名、保存期限和删除要求。未经明确许可不会开展相应使用。谢谢！
