/**
 * Characters 页面 — Phase 3 规范
 *
 * 使用 actions from ../actions/characterActions
 * 使用 adapters from ../adapters/charactersAdapter
 */
import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import {
  Users, UserPlus, Image as ImageIcon, CheckCircle2, AlertTriangle,
  Lock, Layers, ChevronRight, X, Eye, EyeOff,
} from 'lucide-react';
import {
  createCharacterAction,
  setMainReferenceImageAction,
  generateCharacterImagesAction,
  directorConfirmCharacterAction,
} from '../actions/characterActions';
import type { CharacterImageGenerateOptions } from '../actions/characterActions';
import { adaptCharacterToCard } from '../adapters/charactersAdapter';
import { SILICONFLOW_UI_MODELS, getModelMeta } from '../providers/siliconflowImageProvider';
import { configureSiliconFlowProvider } from '../providers/providerRegistry';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  confirmVariant?: 'default' | 'danger';
  onConfirm: () => void;
  onCancel: () => void;
}

function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = '取消',
  confirmVariant = 'default',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl w-full max-w-md p-6 space-y-5">
        <h3 className="text-base font-semibold text-zinc-100">{title}</h3>
        <div className="text-sm text-zinc-300 leading-relaxed space-y-2">{description}</div>
        <div className="flex justify-end gap-3">
          <button
            onClick={onCancel}
            className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-sm transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              confirmVariant === 'danger'
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-blue-600 hover:bg-blue-500 text-white'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Characters() {
  const navigate = useNavigate();
  const { currentProject, currentProjectId, getCurrentCharacters, updateCharacter, latestContinuityRiskLevel } = useAppStore();

  const characters = getCurrentCharacters();
  const riskLevel = latestContinuityRiskLevel();

  const [selectedCharId, setSelectedCharId] = useState<string | null>(
    characters.length > 0 ? characters[0].id : null
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [dialog, setDialog] = useState<{
    type: 'first_ref' | 'replace_ref' | null;
    charId: string;
    imageId: string;
  }>({ type: null, charId: '', imageId: '' });
  const [traitInput, setTraitInput] = useState('');
  const [showImageApiKey, setShowImageApiKey] = useState(false);
  const [imageApiKey, setImageApiKey] = useState('');
  const [imageApiActive, setImageApiActive] = useState(false);
  const [imageApiActivating, setImageApiActivating] = useState(false);
  const [imageApiActivationError, setImageApiActivationError] = useState<string | null>(null);
  const [imageMode, setImageMode] = useState<CharacterImageGenerateOptions['mode']>('balanced');
  const [imageModelId, setImageModelId] = useState('Kwai-Kolors');
  const [imageSize, setImageSize] = useState<CharacterImageGenerateOptions['imageSize']>('1024x1792');
  const [imageCandidateCount, setImageCandidateCount] = useState<1 | 2 | 3 | 4>(3);
  const [imageInferenceSteps, setImageInferenceSteps] = useState<number>(28);
  const [imageGuidanceScale, setImageGuidanceScale] = useState<number>(7.5);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const selectedChar = characters.find(c => c.id === selectedCharId) ?? null;

  if (!currentProjectId || !currentProject) {
    return (
      <div className="p-8 max-w-2xl mx-auto space-y-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-8 text-center space-y-4">
          <Lock className="w-12 h-12 text-zinc-600 mx-auto" />
          <h2 className="text-xl font-semibold text-zinc-300">暂无当前项目</h2>
          <button onClick={() => navigate('/create')} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium">
            创建项目
          </button>
        </div>
      </div>
    );
  }

  const confirmedCount = characters.filter(c => c.directorConfirmed).length;
  const withMainRef = characters.filter(c => !!c.mainReferenceImage).length;
  const reviewPendingCount = characters.filter(
    c => c.status === 'review_pending' || c.requiresReconfirm
  ).length;

  const statusLabel: Record<string, string> = {
    not_started: '未开始',
    basic_completed: '基础完成',
    ready_to_generate: '可生成',
    review_pending: '待复核',
    director_confirmed: '导演确认',
  };

  const statusColor: Record<string, string> = {
    not_started: 'bg-zinc-800 text-zinc-400 border-zinc-700',
    basic_completed: 'bg-zinc-800 text-zinc-300 border-zinc-700',
    ready_to_generate: 'bg-blue-900/30 text-blue-400 border-blue-900/50',
    review_pending: 'bg-orange-900/30 text-orange-400 border-orange-900/50',
    director_confirmed: 'bg-green-900/30 text-green-400 border-green-900/50',
  };

  const handleCreateCharacter = useCallback(() => {
    const result = createCharacterAction({
      name: '',
      archetype: '',
      appearance: '',
      costume: '',
      traits: [],
      imagePrompt: '',
      consistencyKeywords: '',
      negativeKeywords: '',
    });
    if (result.success && result.character) {
      setSelectedCharId(result.character.id);
    }
  }, []);

  const handleActivateImageApi = useCallback(async () => {
    if (!imageApiKey.trim()) return;
    setImageApiActivating(true);
    setImageApiActivationError(null);

    try {
      const { createSiliconFlowImageProvider, siliconFlowHasUsableApiKey } = await import('../providers/siliconflowImageProvider');

      if (!siliconFlowHasUsableApiKey(imageApiKey.trim())) {
        setImageApiActivationError('API Key 格式无效，请检查后重新输入');
        setImageApiActivating(false);
        return;
      }

      configureSiliconFlowProvider(imageApiKey.trim());
      const provider = createSiliconFlowImageProvider({ apiKey: imageApiKey.trim() });
      const health = await provider.healthCheck();

      if (health.status === 'healthy') {
        setImageApiActive(true);
        setImageApiActivationError(null);
      } else {
        setImageApiActivationError(health.testResult?.error ?? 'API 连接失败，请检查 Key 是否正确');
        setImageApiActive(false);
      }
    } catch (err) {
      setImageApiActivationError(err instanceof Error ? err.message : '激活失败');
      setImageApiActive(false);
    }
    setImageApiActivating(false);
  }, [imageApiKey]);

  const handleGenerateImages = useCallback(async (charId: string) => {
    setIsGenerating(true);
    setGenerateError(null);
    const result = await generateCharacterImagesAction(charId, {
      apiKey: imageApiKey.trim() || undefined,
      mode: imageMode,
      modelId: imageModelId,
      imageSize,
      candidateCount: imageCandidateCount,
      numInferenceSteps: imageInferenceSteps,
      guidanceScale: imageGuidanceScale,
    });
    if (!result.success) {
      setGenerateError(result.error ?? '生成失败，请检查 API Key 和模型参数');
    }
    setIsGenerating(false);
  }, [imageApiKey, imageMode, imageModelId, imageSize, imageCandidateCount, imageInferenceSteps, imageGuidanceScale]);

  const handleSetMainReference = useCallback((charId: string, imageId: string) => {
    const char = characters.find(c => c.id === charId);
    if (!char) return;
    const isFirst = !char.mainReferenceImage;
    setDialog({
      type: isFirst ? 'first_ref' : 'replace_ref',
      charId,
      imageId,
    });
  }, [characters]);

  const confirmSetMainReference = useCallback(() => {
    if (!dialog.charId || !dialog.imageId) return;
    setMainReferenceImageAction(dialog.charId, dialog.imageId, dialog.type === 'replace_ref');
    setDialog({ type: null, charId: '', imageId: '' });
  }, [dialog]);

  const handleDirectorConfirm = useCallback((charId: string) => {
    directorConfirmCharacterAction(charId);
  }, []);

  const addTrait = useCallback((charId: string, value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    const char = characters.find(c => c.id === charId);
    if (!char) return;
    if (char.traits.includes(trimmed)) {
      setTraitInput('');
      return;
    }
    updateCharacter(charId, { traits: [...char.traits, trimmed] });
    setTraitInput('');
  }, [characters, updateCharacter]);

  const removeTrait = useCallback((charId: string, trait: string) => {
    const char = characters.find(c => c.id === charId);
    if (!char) return;
    updateCharacter(charId, { traits: char.traits.filter(t => t !== trait) });
  }, [characters, updateCharacter]);

  const isMinimumMet = selectedChar
    ? !!(selectedChar.name && selectedChar.appearance && selectedChar.costume)
    : false;

  const isGenerationReady = selectedChar
    ? isMinimumMet && !!currentProject?.style
    : false;

  const missingGenerationFields = selectedChar
    ? (() => {
        const missing: string[] = [];
        if (!selectedChar.name) missing.push('角色名');
        if (!selectedChar.appearance) missing.push('外貌描述');
        if (!selectedChar.costume) missing.push('服装提示');
        if (!currentProject?.style) missing.push('项目风格');
        return missing;
      })()
    : [];

  const currentDialogChar = characters.find(c => c.id === dialog.charId);

  return (
    <div className="p-6 max-w-[1600px] mx-auto h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 pb-4 shrink-0">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-100 flex items-center gap-3">
            <Users className="w-6 h-6 text-blue-500" />
            角色资产
          </h1>
          <p className="text-sm text-zinc-500 mt-1">先把人立住，再谈镜头怎么拍。</p>
        </div>
        <button
          onClick={handleCreateCharacter}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium transition-colors flex items-center gap-2"
        >
          <UserPlus className="w-4 h-4" />
          新建角色
        </button>
      </div>

      <div className="flex-1 min-h-0 flex gap-6 mt-5 overflow-hidden">
        {/* 左栏 */}
        <div className="w-72 shrink-0 flex flex-col gap-4 overflow-hidden">
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 flex flex-col min-h-0 flex-1 overflow-hidden">
            <h2 className="text-sm font-medium text-zinc-300 mb-3 flex items-center gap-2">
              <Layers className="w-4 h-4" />
              角色列表
            </h2>

            {characters.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 space-y-3">
                <Users className="w-8 h-8 text-zinc-600" />
                <p className="text-sm font-medium text-zinc-400">还没有角色资产</p>
                <button
                  onClick={handleCreateCharacter}
                  className="px-4 py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-900/50 rounded-md text-sm"
                >
                  新增第一个角色
                </button>
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto flex-1 custom-scrollbar pr-1">
                {characters.map(char => (
                  <button
                    key={char.id}
                    onClick={() => setSelectedCharId(char.id)}
                    className={`w-full text-left p-3 rounded-md border transition-all ${
                      selectedCharId === char.id
                        ? 'bg-blue-900/20 border-blue-900/50'
                        : 'bg-zinc-950 border-zinc-800/50 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`font-medium text-sm truncate ${
                        selectedCharId === char.id ? 'text-blue-400' : 'text-zinc-300'
                      }`}>
                        {char.name || '未命名角色'}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${statusColor[char.status]}`}>
                        {statusLabel[char.status]}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {char.archetype && (
                        <div className="text-[10px] text-zinc-500 truncate">{char.archetype}</div>
                      )}
                      <div className="flex items-center gap-2">
                        {char.mainReferenceImage ? (
                          <span className="flex items-center gap-1 text-green-500 text-[10px]">
                            <CheckCircle2 className="w-3 h-3" /> 已有主参考图
                          </span>
                        ) : (
                          <span className="text-[10px] text-zinc-600">未设置主参考图</span>
                        )}
                        {(char.status === 'review_pending' || char.requiresReconfirm) && (
                          <span className="flex items-center gap-0.5 text-orange-400 text-[10px]">
                            <AlertTriangle className="w-3 h-3" /> 高影响变更
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 连续性状态提示 */}
          {riskLevel !== 'pass' && (
            <div className={`p-3 rounded-md border text-xs ${
              riskLevel === 'block' ? 'bg-red-950/20 border-red-900/50 text-red-400' :
              riskLevel === 'warning' ? 'bg-orange-950/20 border-orange-900/50 text-orange-400' :
              'bg-yellow-950/20 border-yellow-900/50 text-yellow-400'
            }`}>
              <AlertTriangle className="w-4 h-4 inline mr-1" />
              连续性：{riskLevel === 'block' ? '阻断' : riskLevel === 'warning' ? '高风险' : '轻微偏离'}
            </div>
          )}
        </div>

        {/* 中栏 */}
        <div className="flex-1 min-w-0 overflow-y-auto custom-scrollbar space-y-5">
          {!selectedChar ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-16 text-center">
              <Users className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
              <p className="text-zinc-400">请从左侧选择一个角色进行编辑</p>
            </div>
          ) : (
            <>
              {/* 基础信息缺失警告 */}
              {!isMinimumMet && (
                <div className="bg-yellow-900/20 border border-yellow-900/50 rounded-md p-3 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-yellow-500 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-medium text-yellow-400">角色基础设定未达标</h3>
                    <p className="text-xs text-yellow-500/80 mt-0.5">
                      建议补全姓名、外观描述和服装信息，以获得更好的图像生成效果。
                    </p>
                  </div>
                </div>
              )}

              {/* 高影响变更警告 */}
              {selectedChar.requiresReconfirm && (
                <div className="bg-orange-900/20 border border-orange-900/50 rounded-md p-3 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-medium text-orange-400">高影响变更待复核</h3>
                    <p className="text-xs text-orange-500/80 mt-0.5">
                      该角色的主参考图已被替换，需要重新提交导演确认后方可恢复「导演已确认」状态。
                    </p>
                  </div>
                </div>
              )}

              {/* 基础角色卡表单 */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-6 space-y-5">
                <h2 className="text-sm font-medium text-zinc-200 uppercase tracking-wider">基础角色卡</h2>
                <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs text-zinc-500">角色名 *</label>
                    <input
                      type="text"
                      value={selectedChar.name}
                      onChange={e => updateCharacter(selectedChar.id, { name: e.target.value })}
                      placeholder="例如：林远"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-zinc-500">角色原型</label>
                    <input
                      type="text"
                      value={selectedChar.archetype}
                      onChange={e => updateCharacter(selectedChar.id, { archetype: e.target.value })}
                      placeholder="例如：悲剧英雄、反抗者"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-zinc-500">年龄范围</label>
                    <input
                      type="text"
                      value={selectedChar.ageRange}
                      onChange={e => updateCharacter(selectedChar.id, { ageRange: e.target.value })}
                      placeholder="例如：25-30"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="space-y-1.5 col-span-2">
                    <label className="text-xs text-zinc-500">服装提示</label>
                    <input
                      type="text"
                      value={selectedChar.costume}
                      onChange={e => updateCharacter(selectedChar.id, { costume: e.target.value })}
                      placeholder="例如：深色风衣，破旧皮质手套"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">外貌描述 *</label>
                  <textarea
                    value={selectedChar.appearance}
                    onChange={e => updateCharacter(selectedChar.id, { appearance: e.target.value })}
                    rows={4}
                    placeholder="描述角色的外貌特征：面部、身形、标志性细节..."
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500 resize-none leading-relaxed"
                  />
                </div>
                {/* 性格特征：标签式输入 */}
                <div className="space-y-2">
                  <label className="text-xs text-zinc-500">性格特征（回车添加标签）</label>
                  <div className="flex flex-wrap gap-2 min-h-[2rem] bg-zinc-950 border border-zinc-800 rounded-md p-2">
                    {selectedChar.traits.map(trait => (
                      <span
                        key={trait}
                        className="flex items-center gap-1 bg-blue-900/30 text-blue-400 text-xs px-2 py-1 rounded border border-blue-900/50"
                      >
                        {trait}
                        <button
                          onClick={() => removeTrait(selectedChar.id, trait)}
                          className="hover:text-red-400 transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={traitInput}
                      onChange={e => setTraitInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTrait(selectedChar.id, traitInput);
                        }
                      }}
                      placeholder={selectedChar.traits.length === 0 ? '输入后回车添加标签' : ''}
                      className="flex-1 min-w-[120px] bg-transparent text-sm text-zinc-200 focus:outline-none placeholder:text-zinc-600"
                    />
                  </div>
                </div>
                {/* 底部状态行 */}
                <div className="flex items-center gap-4 pt-2 border-t border-zinc-800/50 text-xs text-zinc-500">
                  <span>
                    {isMinimumMet ? (
                      <span className="text-green-400">✓ 基础条件已满足</span>
                    ) : (
                      <span className="text-yellow-400">✗ 缺少必要字段</span>
                    )}
                  </span>
                  {selectedChar.updatedAt && (
                    <span>最近保存：{new Date(selectedChar.updatedAt).toLocaleString()}</span>
                  )}
                </div>
              </div>

              {/* 候选图区 */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-medium text-zinc-200 uppercase tracking-wider">
                    候选图（SiliconFlow 文生图）
                  </h2>
                  {imageApiActive && (
                    <span className="flex items-center gap-1.5 text-xs text-green-400">
                      <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
                      API 已激活
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5 col-span-2">
                    <label className="text-xs text-zinc-500">SiliconFlow API Key</label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input
                          type={showImageApiKey ? 'text' : 'password'}
                          value={imageApiKey}
                          onChange={e => {
                            setImageApiKey(e.target.value);
                            setImageApiActive(false);
                            setImageApiActivationError(null);
                          }}
                          placeholder="sk-...（填入后点击「启动」激活）"
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 pr-10 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowImageApiKey(v => !v)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                        >
                          {showImageApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <button
                        onClick={handleActivateImageApi}
                        disabled={!imageApiKey.trim() || imageApiActivating}
                        className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                          imageApiActive
                            ? 'bg-green-700 hover:bg-green-600 text-green-200 border border-green-600'
                            : 'bg-blue-600 hover:bg-blue-500 text-white border border-blue-600'
                        }`}
                        title={imageApiActive ? 'API 已激活，可直接生成' : '激活 SiliconFlow API'}
                      >
                        {imageApiActivating ? (
                          <>
                            <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                            </svg>
                            验证中...
                          </>
                        ) : imageApiActive ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            已激活
                          </>
                        ) : (
                          <>
                            <ImageIcon className="w-4 h-4" />
                            启动
                          </>
                        )}
                      </button>
                    </div>
                    {imageApiActivationError && (
                      <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        {imageApiActivationError}
                      </p>
                    )}
                    <p className="text-[10px] text-zinc-600">
                      留空则使用环境变量 VITE_SILICONFLOW_API_KEY。可前往{' '}
                      <a
                        href="https://cloud.siliconflow.cn/account/ak"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-400 hover:underline"
                      >
                        cloud.siliconflow.cn
                      </a>{' '}
                      获取 API Key
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-zinc-500">生成模式</label>
                    <select
                      value={imageMode}
                      onChange={e => setImageMode(e.target.value as CharacterImageGenerateOptions['mode'])}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="speed">极速（更快）</option>
                      <option value="balanced">平衡（推荐）</option>
                      <option value="quality">高质量</option>
                      <option value="ultra">超高质量</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-zinc-500">模型</label>
                    <select
                      value={imageModelId}
                      onChange={e => {
                        const newModelId = e.target.value;
                        setImageModelId(newModelId);
                        const meta = getModelMeta(newModelId);
                        if (meta?.recommendedSteps) {
                          setImageInferenceSteps(meta.recommendedSteps);
                        }
                        if (meta?.recommendedGuidance) {
                          setImageGuidanceScale(meta.recommendedGuidance);
                        }
                      }}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                    >
                      {SILICONFLOW_UI_MODELS.map(group => (
                        <optgroup key={group.group} label={group.group}>
                          {group.items.map(modelId => (
                            <option key={modelId} value={modelId}>
                              {modelId}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-zinc-500">尺寸</label>
                    <select
                      value={imageSize}
                      onChange={e => setImageSize(e.target.value as CharacterImageGenerateOptions['imageSize'])}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="1024x1792">1024x1792（竖图）</option>
                      <option value="1024x1024">1024x1024（方图）</option>
                      <option value="1792x1024">1792x1024（横图）</option>
                      <option value="768x768">768x768</option>
                      <option value="512x512">512x512</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-zinc-500">候选数量</label>
                    <select
                      value={String(imageCandidateCount)}
                      onChange={e => setImageCandidateCount(Number(e.target.value) as 1 | 2 | 3 | 4)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="1">1 张</option>
                      <option value="2">2 张</option>
                      <option value="3">3 张</option>
                      <option value="4">4 张</option>
                    </select>
                  </div>

                  {/* 推理步数 */}
                  {(() => {
                    const meta = getModelMeta(imageModelId);
                    if (!meta?.supportsNumInferenceSteps) return null;
                    return (
                      <div className="space-y-1.5">
                        <label className="text-xs text-zinc-500">
                          推理步数（1-100，当前推荐：{meta.recommendedSteps}）
                        </label>
                        <input
                          type="range"
                          min="1"
                          max="100"
                          value={imageInferenceSteps}
                          onChange={e => setImageInferenceSteps(Number(e.target.value))}
                          className="w-full accent-blue-500"
                        />
                        <div className="flex justify-between text-[10px] text-zinc-600">
                          <span>更快</span>
                          <span className="text-zinc-400 font-medium">{imageInferenceSteps} 步</span>
                          <span>更高质量</span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* 引导强度（Kolors 系列） */}
                  {(() => {
                    const meta = getModelMeta(imageModelId);
                    if (!meta?.supportsGuidanceScale) return null;
                    return (
                      <div className="space-y-1.5">
                        <label className="text-xs text-zinc-500">
                          引导强度（0-20，当前：{imageGuidanceScale}）
                        </label>
                        <input
                          type="range"
                          min="0"
                          max="20"
                          step="0.5"
                          value={imageGuidanceScale}
                          onChange={e => setImageGuidanceScale(Number(e.target.value))}
                          className="w-full accent-blue-500"
                        />
                        <div className="flex justify-between text-[10px] text-zinc-600">
                          <span>更创意</span>
                          <span className="text-zinc-400 font-medium">{imageGuidanceScale}</span>
                          <span>更忠实提示词</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex items-center justify-end">
                  <button
                    onClick={() => handleGenerateImages(selectedChar.id)}
                    disabled={!isGenerationReady || isGenerating}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium transition-colors flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                    title={!isGenerationReady
                      ? `缺失：${missingGenerationFields.join('、')}`
                      : `生成 ${imageCandidateCount} 张候选图`}
                  >
                    {isGenerating ? (
                      <>
                        <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        生成中...
                      </>
                    ) : (
                      <>
                        <ImageIcon className="w-4 h-4" />
                        生成{imageCandidateCount}张候选图
                      </>
                    )}
                  </button>
                </div>

                {/* 缺失生成条件提示 */}
                {!isGenerationReady && (
                  <div className="bg-yellow-900/10 border border-yellow-900/30 rounded-md p-3 text-xs text-yellow-400/80">
                    <AlertTriangle className="w-4 h-4 inline mr-1" />
                    无法生成候选图。缺失条件：
                    {missingGenerationFields.join('、')}
                  </div>
                )}

                {generateError && (
                  <div className="bg-red-900/10 border border-red-900/30 rounded-md p-3 text-xs text-red-400">
                    <AlertTriangle className="w-4 h-4 inline mr-1" />
                    生成失败：{generateError}
                  </div>
                )}

                {/* 3 张候选图 */}
                <div className="grid grid-cols-3 gap-3">
                  {selectedChar.candidateImages.map((img, idx) => {
                    const isMain = selectedChar.mainReferenceImage?.id === img.id;
                    return (
                      <div
                        key={img.id}
                        className={`rounded-lg overflow-hidden border-2 transition-all cursor-pointer group relative ${
                          isMain
                            ? 'border-green-500 shadow-lg shadow-green-500/20'
                            : 'border-zinc-800 hover:border-zinc-600'
                        }`}
                        onClick={() => handleSetMainReference(selectedChar.id, img.id)}
                      >
                        <div className="aspect-[2/3] bg-zinc-800">
                          <img
                            src={img.url}
                            alt={`候选图 ${idx + 1}`}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        {isMain && (
                          <div className="absolute top-2 left-2 bg-green-500 text-white text-[10px] font-bold px-2 py-1 rounded shadow flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> 当前主图
                          </div>
                        )}
                        <div className="p-2 bg-zinc-900 border-t border-zinc-800">
                          <button
                            onClick={e => { e.stopPropagation(); handleSetMainReference(selectedChar.id, img.id); }}
                            className={`w-full text-xs py-1.5 rounded transition-colors ${
                              isMain
                                ? 'bg-green-900/30 text-green-400 border border-green-900/50'
                                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'
                            }`}
                          >
                            {isMain ? '当前主图' : '设为主参考图'}
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {selectedChar.candidateImages.length === 0 && (
                    <div className="col-span-3 aspect-[2/3] rounded-lg border-2 border-dashed border-zinc-700 flex flex-col items-center justify-center text-zinc-500 bg-zinc-900/50">
                      <ImageIcon className="w-10 h-10 mb-2 opacity-40" />
                      <p className="text-sm">点击上方「生成候选图」生成图像</p>
                      <p className="text-xs text-zinc-600 mt-1">基于外貌和服装描述生成</p>
                    </div>
                  )}
                </div>

                {/* 操作按钮行 */}
                <div className="flex items-center gap-3 pt-3 border-t border-zinc-800">
                  <button
                    onClick={() => handleDirectorConfirm(selectedChar.id)}
                    disabled={!selectedChar.mainReferenceImage}
                    className="px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-md text-sm font-medium transition-colors flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                    title={!selectedChar.mainReferenceImage ? '请先设置主参考图' : undefined}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    提交导演确认
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* 右栏 */}
        <div className="w-72 shrink-0 space-y-4 overflow-y-auto custom-scrollbar">
          {/* 项目级摘要卡 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-3">
            <h2 className="text-sm font-medium text-zinc-300">角色资产总览</h2>
            <div className="space-y-2">
              {[
                { label: '已创建角色', value: characters.length, color: 'text-zinc-200' },
                { label: '已有主参考图', value: withMainRef, color: 'text-green-400' },
                { label: '已导演确认', value: confirmedCount, color: 'text-blue-400' },
                { label: '待处理高影响变更', value: reviewPendingCount, color: 'text-orange-400' },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-xs text-zinc-500">{label}</span>
                  <span className={`text-sm font-medium ${color}`}>{value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 当前角色状态卡 */}
          {selectedChar && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-3">
              <h2 className="text-sm font-medium text-zinc-300">当前角色状态</h2>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-500">状态</span>
                  <span className={`text-xs px-1.5 py-0.5 rounded border ${statusColor[selectedChar.status]}`}>
                    {statusLabel[selectedChar.status]}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-500">导演确认</span>
                  <span className={`text-xs ${selectedChar.directorConfirmed ? 'text-green-400' : 'text-zinc-500'}`}>
                    {selectedChar.directorConfirmed ? '✓ 已确认' : '— 未确认'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-500">需要重新确认</span>
                  <span className={`text-xs ${selectedChar.requiresReconfirm ? 'text-orange-400' : 'text-zinc-500'}`}>
                    {selectedChar.requiresReconfirm ? '⚠ 是' : '— 否'}
                  </span>
                </div>
                {selectedChar.candidateImages.length > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-500">候选图数量</span>
                    <span className="text-xs text-zinc-300">{selectedChar.candidateImages.length} 张</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 高影响提示区 */}
          {selectedChar?.mainReferenceImage && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-3">
              <h2 className="text-sm font-medium text-zinc-300">高影响提示</h2>
              <div className="space-y-2">
                <div className="flex items-start gap-2 text-xs text-zinc-400">
                  <AlertTriangle className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                  <span>已设置主参考图，后续分场与连续性检查会优先基于它。</span>
                </div>
                <button
                  onClick={() => navigate('/story')}
                  className="w-full flex items-center justify-between px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-xs transition-colors"
                >
                  <span>查看分场 →</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 弹窗层 */}
      <ConfirmDialog
        open={dialog.type === 'first_ref'}
        title="设为主参考图"
        description={
          <p>
            这张图将作为 <strong className="text-zinc-100">{currentDialogChar?.name || '当前角色'}</strong> 的主参考图。
            确认后，后续分场与连续性检查会优先基于它。
          </p>
        }
        confirmLabel="确认设置"
        onConfirm={confirmSetMainReference}
        onCancel={() => setDialog({ type: null, charId: '', imageId: '' })}
      />

      <ConfirmDialog
        open={dialog.type === 'replace_ref'}
        title="这是高影响修改"
        description={
          <div className="space-y-3">
            <p>你正在替换 <strong className="text-zinc-100">{currentDialogChar?.name}</strong> 的主参考图。</p>
            <div className="space-y-1.5 bg-orange-950/20 border border-orange-900/30 rounded p-3 text-orange-300 text-xs">
              <p className="font-medium text-orange-400">⚠ 将触发以下影响：</p>
              <ul className="list-disc list-inside space-y-0.5">
                <li>自动触发连续性检查</li>
                <li>受影响内容将进入「待复核」状态</li>
                <li>需重新提交导演确认</li>
              </ul>
            </div>
          </div>
        }
        confirmLabel="确认替换并检查连续性"
        confirmVariant="danger"
        onConfirm={confirmSetMainReference}
        onCancel={() => setDialog({ type: null, charId: '', imageId: '' })}
      />
    </div>
  );
}
