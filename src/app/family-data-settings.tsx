import type { ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import type { LearningSettingsProps } from './settings-types';
import type { Bootstrap, Json } from '../domain/learning-api';
import { api } from '../platform/api-client';
import { isMacApp } from '../platform/mac-app';
import { CopyCode } from './copy-code';
import { formatAttemptTime } from './labels';
import { Notice } from './notice';
import { PairingManagement } from './pairing-management';

export function FamilyDataSettings({
  boot,
  busy,
  act,
  refresh,
  progress,
  error,
  advancedSettings,
}: Pick<LearningSettingsProps, 'busy' | 'act' | 'refresh' | 'progress'> & {
  boot: Bootstrap;
  error: string;
  advancedSettings?: ReactNode;
}) {
  const [confirm, setConfirm] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [exportJson, setExportJson] = useState('');
  const [exportRevision, setExportRevision] = useState<number | null>(null);
  const [importPreview, setImportPreview] = useState<Json | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [importConfirmation, setImportConfirmation] = useState('');
  const [importComplete, setImportComplete] = useState(false);
  const [devices, setDevices] = useState<Json[]>([]);
  const [deviceModels, setDeviceModels] = useState<Record<string, string>>({});
  const [revokeDeviceId, setRevokeDeviceId] = useState('');
  const [deviceError, setDeviceError] = useState('');
  const isParent = Boolean(boot.device?.isParent);
  const reloadDevices = useCallback(async () => {
    const result = await api('/devices');
    setDevices(result.devices as Json[]);
    setDeviceError('');
  }, []);
  useEffect(() => {
    if (!isParent) return;
    let cancelled = false;
    void api('/devices')
      .then((result) => {
        if (!cancelled) setDevices(result.devices as Json[]);
      })
      .catch((reason: Error) => {
        if (!cancelled) setDeviceError(reason.message);
      });
    return () => {
      cancelled = true;
    };
  }, [isParent]);
  return (
    <div className="parent-settings-group">
      <h3 className="parent-category">设备与数据</h3>
      {!isMacApp() && (
        <details className="parent-section">
          <summary>已连接设备</summary>
          {isParent && (
            <div className="device-management">
              <div>
                <strong>已连接设备</strong>
                <button className="quiet" disabled={busy} onClick={() => void act(reloadDevices)}>
                  刷新设备列表
                </button>
                <p>撤销后，该设备下次连接时需要重新配对；学习记录会保留。</p>
              </div>
              <ul className="device-list">
                {devices.map((device) => (
                  <li key={device.id}>
                    <div>
                      <strong>{device.label}</strong>
                      <small>
                        {device.current ? '本机家长设备' : '家庭设备'} · 配对时间：
                        {formatAttemptTime(device.createdAt)}
                      </small>
                      <p>设备型号：{device.model || '尚未记录，可填写具体型号'}</p>
                      <p>
                        最后连接服务：
                        {device.lastConnectedAt
                          ? formatAttemptTime(device.lastConnectedAt)
                          : '尚未记录'}
                      </p>
                      {device.pairingCode ? (
                        <>
                          <small>配对码（已使用，不能再次配对）</small>
                          <CopyCode
                            key={device.pairingCode}
                            code={device.pairingCode}
                            label={`${device.label}的已用配对码`}
                          />
                        </>
                      ) : (
                        <p>配对码：历史记录未保存</p>
                      )}
                      <details>
                        <summary>修改设备型号</summary>
                        <label>
                          设备型号
                          <input
                            value={deviceModels[device.id] ?? device.model ?? ''}
                            maxLength={80}
                            placeholder="例如：iPad Air 5"
                            onChange={(event) =>
                              setDeviceModels((current) => ({
                                ...current,
                                [device.id]: event.target.value,
                              }))
                            }
                          />
                        </label>
                        <button
                          className="quiet"
                          disabled={busy || !(deviceModels[device.id] ?? device.model ?? '').trim()}
                          onClick={() =>
                            void act(async () => {
                              await api(`/devices/${device.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({
                                  model: deviceModels[device.id] ?? device.model,
                                }),
                              });
                              await reloadDevices();
                            })
                          }
                        >
                          保存设备型号
                        </button>
                      </details>
                    </div>
                    {!device.current &&
                      (revokeDeviceId === device.id ? (
                        <div className="device-actions">
                          <button
                            className="danger-button"
                            onClick={() =>
                              void act(async () => {
                                await api(`/devices/${device.id}`, { method: 'DELETE' });
                                setRevokeDeviceId('');
                                await reloadDevices();
                                await refresh();
                              })
                            }
                          >
                            确认撤销
                          </button>
                          <button className="quiet" onClick={() => setRevokeDeviceId('')}>
                            取消
                          </button>
                        </div>
                      ) : (
                        <button className="quiet" onClick={() => setRevokeDeviceId(device.id)}>
                          撤销设备
                        </button>
                      ))}
                  </li>
                ))}
              </ul>
              {devices.length === 0 && <p>目前没有已配对设备。</p>}
              <Notice
                error={deviceError}
                onReconnect={() =>
                  void act(async () => {
                    await reloadDevices();
                    setDeviceError('');
                  })
                }
              />
            </div>
          )}
        </details>
      )}
      {!isMacApp() && (
        <details className="parent-section">
          <summary>连接其他设备</summary>
          <PairingManagement />
        </details>
      )}
      <details className="parent-section">
        <summary>备份与恢复</summary>
        <Notice
          error={/^(BACKUP_|IMPORT_)/.test(error) ? error : ''}
          onReconnect={() => void act(refresh)}
        />
        <div className="parent-setting">
          <div>
            <strong>学习进度</strong>
            <p>
              家庭进度修订号 {progress.revision} · {progress.attemptCount ?? 0} 次练习记录
            </p>
          </div>
          <button
            className="quiet"
            disabled={!boot.device?.isParent}
            onClick={() =>
              void act(async () => {
                const data = await api('/profiles/export');
                const contents = JSON.stringify(data, null, 2);
                setExportJson(contents);
                const downloadUrl = URL.createObjectURL(
                  new Blob([contents], { type: 'application/json' }),
                );
                const downloadLink = document.createElement('a');
                downloadLink.href = downloadUrl;
                downloadLink.download = `love-pinyin-backup-${new Date().toISOString().slice(0, 10)}.json`;
                document.body.append(downloadLink);
                downloadLink.click();
                downloadLink.remove();
                window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
                setExportRevision(data.profile.revision);
              })
            }
          >
            导出家庭数据
          </button>
        </div>
        {exportJson && exportRevision === progress.revision && (
          <div>
            <p role="status">已生成家庭备份并开始下载，请在浏览器下载中确认文件已保存。</p>
            <details>
              <summary>技术详情：查看 JSON</summary>
              <textarea
                className="export-box"
                aria-label="导出的 JSON 数据"
                readOnly
                value={exportJson}
              />
            </details>
          </div>
        )}
        <div className="parent-setting import-setting">
          <div>
            <strong>从家庭备份恢复</strong>
            <p>备份只发送到这台家庭电脑的服务，不会发送给第三方。</p>
          </div>
          <label className="file-control">
            选择 JSON 备份
            <input
              aria-label="导入家庭备份文件"
              type="file"
              accept="application/json,.json"
              disabled={!isParent}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.currentTarget.value = '';
                setImportPreview(null);
                setImportConfirmation('');
                setImportComplete(false);
                if (!file) return;
                void act(async () => {
                  if (file.size > 16 * 1_048_576) throw new Error('BACKUP_TOO_LARGE');
                  const contents = await file.text();
                  const result = await api('/profiles/import-preview', {
                    method: 'POST',
                    body: contents,
                  });
                  setImportFileName(file.name);
                  setImportPreview(result);
                });
              }}
            />
          </label>
          {importPreview && (
            <div className="import-preview" aria-label="备份导入预览">
              <strong>{importFileName} · 已通过格式检查</strong>
              {importPreview.migratedFromContentVersion && (
                <p>这份备份来自较早课程，恢复后会保留当时的题目和成绩。</p>
              )}
              {importPreview.migratedFromSchemaVersion && (
                <p>
                  这份 schema v{importPreview.migratedFromSchemaVersion}{' '}
                  备份已显式迁移；旧备份没有待校时标记，历史练习按普通记录导入。
                </p>
              )}
              <p>
                将整体替换为 {importPreview.counts.attempts} 条练习、
                {importPreview.counts.sessions} 个会话、
                {importPreview.counts.skippedInstances} 道跳过题和
                {importPreview.counts.reviewPlans} 项复习计划；其中待校时练习{' '}
                {importPreview.counts.clockPendingAttempts ?? 0} 条。拼读识别摘要{' '}
                {importPreview.counts.pronunciationAttempts ?? 0} 条。
              </p>
              <p>此操作会替换本家庭全部学习记录；已经下载的旧备份无法远程删除。</p>
              <p>
                同时恢复备份中的游戏时长约定与使用额度；缺少游戏字段的旧备份会使用默认时长并清空游戏额度。
              </p>
              <label className="import-confirm-label">
                输入“替换家庭学习档案”确认
                <input
                  aria-label="确认替换家庭学习档案文字"
                  value={importConfirmation}
                  onChange={(event) => setImportConfirmation(event.target.value)}
                />
              </label>
              <button
                className="danger-button"
                disabled={!isParent || importConfirmation !== '替换家庭学习档案' || busy}
                onClick={() =>
                  void act(async () => {
                    await api('/profiles/import', {
                      method: 'POST',
                      body: JSON.stringify({
                        previewToken: importPreview.previewToken,
                        sha256: importPreview.sha256,
                        expectedRevision: importPreview.revision,
                      }),
                    });
                    setImportPreview(null);
                    setImportConfirmation('');
                    setImportComplete(true);
                    setExportJson('');
                    setExportRevision(null);
                    await refresh();
                  })
                }
              >
                确认替换家庭数据
              </button>
            </div>
          )}
          {importComplete && <p role="status">家庭数据已恢复。</p>}
        </div>
      </details>
      {advancedSettings}
      <details className="parent-section">
        <summary>删除与重置</summary>
        <div className="parent-setting danger-setting">
          <div>
            <strong>删除所有学习记录</strong>
            <p>删除后无法恢复。输入“删除我的学习记录”后才会启用。</p>
          </div>
          <input
            aria-label="确认删除文字"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder="输入确认文字"
          />
          <button
            className="danger-button"
            disabled={!boot.device?.isParent || confirm !== '删除我的学习记录'}
            onClick={() => {
              if (confirm === '删除我的学习记录')
                void act(async () => {
                  await api('/profiles/data', {
                    method: 'DELETE',
                    body: JSON.stringify({ confirmation: confirm }),
                  });
                  setExportJson('');
                  setExportRevision(null);
                  setConfirm('');
                  await refresh();
                });
            }}
          >
            删除记录
          </button>
        </div>
        <div className="parent-setting danger-setting">
          <div>
            <strong>重置家庭档案</strong>
            <p>
              将删除全家的学习记录和家长设置，并撤销所有浏览器配对、清除未使用的配对码。
              {isMacApp() ? '应用将自动重新连接。' : '完成后需在家庭电脑本机重新配对。'}
              课程与应用不会卸载；已下载的备份无法远程删除。
            </p>
          </div>
          <input
            aria-label="确认重置家庭档案文字"
            value={resetConfirm}
            onChange={(event) => setResetConfirm(event.target.value)}
            placeholder="输入重置家庭档案"
          />
          <button
            className="danger-button"
            disabled={!isParent || resetConfirm !== '重置家庭档案' || busy}
            onClick={() => {
              if (resetConfirm === '重置家庭档案')
                void act(async () => {
                  await api('/profiles/reset', {
                    method: 'DELETE',
                    body: JSON.stringify({ confirmation: resetConfirm }),
                  });
                  window.location.reload();
                });
            }}
          >
            重置家庭档案
          </button>
        </div>
      </details>
      {!isMacApp() && (
        <button
          className="quiet"
          onClick={() =>
            void act(async () => {
              await api('/session', { method: 'DELETE' });
              window.location.reload();
            })
          }
        >
          退出此设备配对
        </button>
      )}
      {!boot.device?.isParent && <p className="adult-hint">此设备尚未取得家长管理权限。</p>}
    </div>
  );
}
