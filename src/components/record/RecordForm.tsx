import * as React from 'react';
import {
  Calendar,
  Clock,
  Timer,
  FileText,
  AlertCircle,
  Check,
  X,
  Sparkles,
  Plus,
  Trash2,
  GripVertical,
} from 'lucide-react';
import type { NoiseRecord, NoiseType, LocationTag, TimeSlot } from '@/types';
import { getNoiseTypeConfig } from '@/constants/noiseTypes';
import { formatNoiseType } from '@/utils/formatUtils';
import {
  calculateDuration,
  calculateSlotDuration,
  calculateTotalDuration,
  formatDate,
  normalizeRecordTimeSlots,
  validateTimeSlot,
  formatTimeSlotsText,
  getDurationText,
} from '@/utils/dateUtils';
import { generateTimeBasedId } from '@/utils/idUtils';
import { useRecordsStore } from '@/store/useRecordsStore';
import { Button } from '@/components/ui/Button';
import { NoiseTypePicker } from './NoiseTypePicker';
import { IntensitySlider } from './IntensitySlider';
import { LocationPicker } from './LocationPicker';
import { ImpactTagPicker } from './ImpactTagPicker';
import { EvidenceUploader } from './EvidenceUploader';
import { cn } from '@/lib/utils';

type IntensityLevel = 1 | 2 | 3 | 4 | 5;

export interface RecordFormProps {
  editingRecord?: NoiseRecord | null;
  onCancel?: () => void;
  onSuccess?: () => void;
  className?: string;
}

interface FormState {
  title: string;
  date: string;
  startTime: string;       // 兼容字段：最早开始时间
  endTime: string;         // 兼容字段：最晚结束时间
  durationMinutes: number; // 累加总时长
  timeSlots: TimeSlot[];   // 多时间段列表
  noiseType: NoiseType;
  intensity: IntensityLevel;
  location: LocationTag;
  impactTagIds: string[];
  description: string;
}

interface FormErrors {
  title?: string;
  date?: string;
  timeSlots?: string;
  durationMinutes?: string;
  noiseType?: string;
  description?: string;
}

interface SlotErrors {
  [slotId: string]: string;
}

/** 创建一个默认时段（基于当前时间 +30分钟） */
const createDefaultSlot = (startTime?: string, endTime?: string): TimeSlot => {
  if (startTime && endTime) {
    return {
      id: generateTimeBasedId('slot'),
      startTime,
      endTime,
    };
  }
  const now = new Date();
  const startH = String(now.getHours()).padStart(2, '0');
  const startM = String(now.getMinutes()).padStart(2, '0');
  const endDate = new Date(now.getTime() + 30 * 60 * 1000);
  const endH = String(endDate.getHours()).padStart(2, '0');
  const endM = String(endDate.getMinutes()).padStart(2, '0');
  return {
    id: generateTimeBasedId('slot'),
    startTime: `${startH}:${startM}`,
    endTime: `${endH}:${endM}`,
  };
};

const getDefaultState = (): FormState => {
  const now = new Date();
  const defaultSlot = createDefaultSlot();
  const slots = [defaultSlot];
  const totalMinutes = calculateTotalDuration(slots);
  return {
    title: '',
    date: formatDate(now),
    startTime: defaultSlot.startTime,
    endTime: defaultSlot.endTime,
    durationMinutes: totalMinutes,
    timeSlots: slots,
    noiseType: 'other',
    intensity: 3,
    location: 'unknown',
    impactTagIds: [],
    description: '',
  };
};

const generateDefaultTitle = (noiseType: NoiseType, date: string, startTime: string): string => {
  const typeName = formatNoiseType(noiseType);
  const dateStr = date.replace(/-/g, '/').slice(5);
  return `${dateStr} ${startTime} ${typeName}记录`;
};

const SectionHeader: React.FC<{ title: string; required?: boolean }> = ({ title, required }) => (
  <div className="flex items-center gap-2 mb-3">
    <div className="w-1 h-4 rounded-full bg-primary shrink-0" />
    <h4 className="text-sm font-semibold text-slate-800">
      {title}
      {required && <span className="text-rose-500 ml-0.5">*</span>}
    </h4>
  </div>
);

const FieldError: React.FC<{ message?: string }> = ({ message }) => {
  if (!message) return null;
  return (
    <div className="flex items-center gap-1 mt-1.5 text-xs text-rose-600">
      <AlertCircle className="w-3 h-3 shrink-0" />
      {message}
    </div>
  );
};

const Toast: React.FC<{ message: string; type: 'success' | 'error'; onClose: () => void }> = ({
  message,
  type,
  onClose,
}) => {
  React.useEffect(() => {
    const t = setTimeout(onClose, 2500);
    return () => clearTimeout(t);
  }, [onClose]);

  return (
    <div className="fixed top-4 right-4 z-50 animate-scale-in">
      <div
        className={cn(
          'flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border',
          type === 'success'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-rose-50 text-rose-800 border-rose-200',
        )}
      >
        {type === 'success' ? (
          <Check className="w-4 h-4 shrink-0" />
        ) : (
          <AlertCircle className="w-4 h-4 shrink-0" />
        )}
        <span className="text-sm font-medium">{message}</span>
        <button
          onClick={onClose}
          className="ml-2 p-0.5 rounded hover:bg-black/5 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const RecordForm: React.FC<RecordFormProps> = ({
  editingRecord,
  onCancel,
  onSuccess,
  className,
}) => {
  const addRecord = useRecordsStore((s) => s.addRecord);
  const updateRecord = useRecordsStore((s) => s.updateRecord);
  const closeForm = useRecordsStore((s) => s.closeForm);

  const isEditing = !!editingRecord;

  const [formState, setFormState] = React.useState<FormState>(() => {
    if (editingRecord) {
      // 编辑模式：规范化已有记录的时间段
      const normalized = normalizeRecordTimeSlots(editingRecord);
      return {
        title: normalized.title,
        date: normalized.date,
        startTime: normalized.startTime,
        endTime: normalized.endTime,
        durationMinutes: normalized.durationMinutes,
        timeSlots: [...normalized.timeSlots],
        noiseType: normalized.noiseType,
        intensity: normalized.intensity,
        location: normalized.location,
        impactTagIds: [...normalized.impactTagIds],
        description: normalized.description,
      };
    }
    return getDefaultState();
  });

  const [errors, setErrors] = React.useState<FormErrors>({});
  const [slotErrors, setSlotErrors] = React.useState<SlotErrors>({});
  const [autoGenerateTitle, setAutoGenerateTitle] = React.useState(!isEditing);
  const [toast, setToast] = React.useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const [titleGeneratedFrom, setTitleGeneratedFrom] = React.useState<{
    noiseType: NoiseType;
    date: string;
    startTime: string;
  } | null>(null);

  /** 计算当前 timeSlots 的总时长、最早开始、最晚结束并同步到统一字段 */
  const recalcFromTimeSlots = (slots: TimeSlot[]) => {
    const total = calculateTotalDuration(slots);
    // 最早开始时间
    const sortedByStart = [...slots].sort((a, b) => a.startTime.localeCompare(b.startTime));
    const earliest = sortedByStart[0]?.startTime || '';
    // 最晚结束时间
    const sortedByEnd = [...slots].sort((a, b) => b.endTime.localeCompare(a.endTime));
    const latest = sortedByEnd[0]?.endTime || '';
    return { earliest, latest, total };
  };

  /** 更新非时间段字段 */
  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setFormState((prev) => {
      const next = { ...prev, [key]: value };

      if (
        autoGenerateTitle &&
        !isEditing &&
        (key === 'noiseType' || key === 'date')
      ) {
        const nt = key === 'noiseType' ? (value as NoiseType) : prev.noiseType;
        const dt = key === 'date' ? (value as string) : prev.date;
        const st = (next as FormState).startTime || prev.startTime;
        next.title = generateDefaultTitle(nt, dt, st);
        setTitleGeneratedFrom({ noiseType: nt, date: dt, startTime: st });
      }

      return next;
    });
  };

  /** 时间段操作：更新单个时段的某个字段 */
  const updateSlotField = (slotId: string, field: 'startTime' | 'endTime', value: string) => {
    setFormState((prev) => {
      const newSlots = prev.timeSlots.map((s) =>
        s.id === slotId ? { ...s, [field]: value } : s
      );
      // 计算最新的统一字段
      const { earliest, latest, total } = recalcFromTimeSlots(newSlots);
      const next = {
        ...prev,
        timeSlots: newSlots,
        startTime: earliest,
        endTime: latest,
        durationMinutes: total,
      };

      // 如果最早开始时间变了，自动生成标题时要同步更新
      if (autoGenerateTitle && !isEditing) {
        const nt = next.noiseType;
        const dt = next.date;
        const st = earliest;
        next.title = generateDefaultTitle(nt, dt, st);
        setTitleGeneratedFrom({ noiseType: nt, date: dt, startTime: st });
      }

      return next;
    });

    // 清除该槽位之前的错误
    setSlotErrors((prev) => {
      if (!prev[slotId]) return prev;
      const { [slotId]: _, ...rest } = prev;
      return rest;
    });
  };

  /** 时间段操作：新增一个时段 */
  const addTimeSlot = () => {
    setFormState((prev) => {
      // 基于最后一个时段结束时间 +10 分钟 作为新时段的开始
      const slots = [...prev.timeSlots];
      const lastSlot = slots[slots.length - 1];
      let newSlot: TimeSlot;
      if (lastSlot) {
        // 尝试在最后一个时段的基础上往后加 10 分钟
        try {
          const [h, m] = lastSlot.endTime.split(':').map(Number);
          const base = new Date();
          base.setHours(h, m + 10, 0, 0);
          const startH = String(base.getHours()).padStart(2, '0');
          const startM = String(base.getMinutes()).padStart(2, '0');
          const endBase = new Date(base.getTime() + 30 * 60 * 1000);
          const endH = String(endBase.getHours()).padStart(2, '0');
          const endM = String(endBase.getMinutes()).padStart(2, '0');
          newSlot = {
            id: generateTimeBasedId('slot'),
            startTime: `${startH}:${startM}`,
            endTime: `${endH}:${endM}`,
          };
        } catch {
          newSlot = createDefaultSlot();
        }
      } else {
        newSlot = createDefaultSlot();
      }

      const newSlots = [...slots, newSlot];
      const { earliest, latest, total } = recalcFromTimeSlots(newSlots);
      return {
        ...prev,
        timeSlots: newSlots,
        startTime: earliest,
        endTime: latest,
        durationMinutes: total,
      };
    });
  };

  /** 时间段操作：删除一个时段 */
  const removeTimeSlot = (slotId: string) => {
    setFormState((prev) => {
      // 至少保留一个时段
      if (prev.timeSlots.length <= 1) {
        return prev;
      }
      const newSlots = prev.timeSlots.filter((s) => s.id !== slotId);
      const { earliest, latest, total } = recalcFromTimeSlots(newSlots);
      return {
        ...prev,
        timeSlots: newSlots,
        startTime: earliest,
        endTime: latest,
        durationMinutes: total,
      };
    });

    // 清除该槽位的错误
    setSlotErrors((prev) => {
      if (!prev[slotId]) return prev;
      const { [slotId]: _, ...rest } = prev;
      return rest;
    });
  };

  React.useEffect(() => {
    if (autoGenerateTitle && !isEditing && !titleGeneratedFrom) {
      const defaultTitle = generateDefaultTitle(
        formState.noiseType,
        formState.date,
        formState.startTime,
      );
      setFormState((prev) => ({ ...prev, title: defaultTitle }));
      setTitleGeneratedFrom({
        noiseType: formState.noiseType,
        date: formState.date,
        startTime: formState.startTime,
      });
    }
  }, [autoGenerateTitle, isEditing, titleGeneratedFrom, formState.noiseType, formState.date, formState.startTime]);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTitle = e.target.value;
    updateField('title', newTitle);

    if (!isEditing) {
      const expected = titleGeneratedFrom
        ? generateDefaultTitle(
            titleGeneratedFrom.noiseType,
            titleGeneratedFrom.date,
            titleGeneratedFrom.startTime,
          )
        : '';
      if (newTitle !== expected && autoGenerateTitle) {
        setAutoGenerateTitle(false);
      }
    }
  };

  const validate = (): boolean => {
    const newErrors: FormErrors = {};
    const newSlotErrors: SlotErrors = {};

    if (!formState.title.trim()) {
      newErrors.title = '请输入记录标题';
    }

    if (!formState.date) {
      newErrors.date = '请选择发生日期';
    }

    // 验证每个时间段
    if (!formState.timeSlots || formState.timeSlots.length === 0) {
      newErrors.timeSlots = '至少需要一个时间段';
    } else {
      let hasSlotError = false;
      formState.timeSlots.forEach((slot) => {
        const result = validateTimeSlot(slot);
        if (!result.valid && result.error) {
          newSlotErrors[slot.id] = result.error;
          hasSlotError = true;
        }
      });
      if (hasSlotError) {
        newErrors.timeSlots = '请检查所有时间段是否设置正确';
      }
    }

    if (formState.durationMinutes < 0) {
      newErrors.durationMinutes = '持续时长不能为负数';
    }

    setErrors(newErrors);
    setSlotErrors(newSlotErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!validate()) {
      setToast({ message: '请检查并完善必填项', type: 'error' });
      return;
    }

    try {
      const recordData = {
        title: formState.title.trim(),
        date: formState.date,
        startTime: formState.startTime,
        endTime: formState.endTime,
        durationMinutes: formState.durationMinutes,
        timeSlots: formState.timeSlots,
        noiseType: formState.noiseType,
        intensity: formState.intensity,
        description: formState.description.trim(),
        location: formState.location,
        impactTagIds: formState.impactTagIds,
        evidenceIds: editingRecord?.evidenceIds ?? [],
      };

      if (isEditing && editingRecord) {
        updateRecord(editingRecord.id, recordData);
        setToast({ message: '记录更新成功！', type: 'success' });
      } else {
        addRecord(recordData);
        setToast({ message: '记录保存成功！', type: 'success' });
      }

      setTimeout(() => {
        closeForm();
        onSuccess?.();
      }, 800);
    } catch (err) {
      console.error('保存失败:', err);
      setToast({ message: '保存失败，请重试', type: 'error' });
    }
  };

  const handleCancel = () => {
    onCancel?.();
    closeForm();
  };

  const regenerateTitle = () => {
    const newTitle = generateDefaultTitle(formState.noiseType, formState.date, formState.startTime);
    updateField('title', newTitle);
    setAutoGenerateTitle(true);
    setTitleGeneratedFrom({
      noiseType: formState.noiseType,
      date: formState.date,
      startTime: formState.startTime,
    });
  };

  /** 时间段卡片组件 */
  const TimeSlotRow: React.FC<{
    slot: TimeSlot;
    index: number;
    canRemove: boolean;
  }> = ({ slot, index, canRemove }) => {
    const slotDuration = calculateSlotDuration(slot);
    const hasError = !!slotErrors[slot.id];
    return (
      <div
        className={cn(
          'group relative grid grid-cols-[auto_1fr_1fr_auto_auto] gap-3 items-end p-3 rounded-xl border transition-all',
          hasError
            ? 'border-rose-200 bg-rose-50/30'
            : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
        )}
      >
        <div className="flex flex-col items-center gap-1 pt-2">
          <GripVertical className="w-4 h-4 text-slate-300" />
          <span className="text-[10px] font-medium text-slate-400">#{index + 1}</span>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1.5">
            <Clock className="w-3 h-3 inline mr-1 text-slate-400" />
            开始时间
          </label>
          <input
            type="time"
            value={slot.startTime}
            onChange={(e) => updateSlotField(slot.id, 'startTime', e.target.value)}
            className={cn(
              'w-full px-3 py-2 text-sm rounded-lg border bg-white text-slate-700',
              'focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all',
              hasError ? 'border-rose-300 focus:ring-rose-200' : 'border-slate-200'
            )}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1.5">
            <Clock className="w-3 h-3 inline mr-1 text-slate-400" />
            结束时间
          </label>
          <input
            type="time"
            value={slot.endTime}
            onChange={(e) => updateSlotField(slot.id, 'endTime', e.target.value)}
            className={cn(
              'w-full px-3 py-2 text-sm rounded-lg border bg-white text-slate-700',
              'focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all',
              hasError ? 'border-rose-300 focus:ring-rose-200' : 'border-slate-200'
            )}
          />
        </div>

        <div className="flex flex-col items-center pb-2">
          <span className="text-[10px] text-slate-400 mb-1">小计</span>
          <span className={cn(
            'text-sm font-semibold px-2 py-1 rounded-md',
            slotDuration > 0 ? 'bg-primary/10 text-primary' : 'bg-slate-100 text-slate-400'
          )}>
            {getDurationText(slotDuration)}
          </span>
        </div>

        <div className="pb-2">
          <button
            type="button"
            onClick={() => removeTimeSlot(slot.id)}
            disabled={!canRemove}
            className={cn(
              'p-2 rounded-lg transition-all',
              canRemove
                ? 'text-slate-400 hover:text-rose-500 hover:bg-rose-50 cursor-pointer'
                : 'text-slate-200 cursor-not-allowed'
            )}
            title={canRemove ? '删除此时段' : '至少保留一个时段'}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {hasError && (
          <div className="col-span-full flex items-center gap-1 pt-1 text-xs text-rose-600 border-t border-rose-100 mt-1">
            <AlertCircle className="w-3 h-3 shrink-0" />
            {slotErrors[slot.id]}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      <form onSubmit={handleSubmit} className={cn('space-y-6', className)} noValidate>
        <div className="card-base p-5 space-y-5">
            <SectionHeader title="基本信息" required />

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                记录标题
                <span className="text-rose-500 ml-0.5">*</span>
                {!isEditing && (
                  <button
                    type="button"
                    onClick={regenerateTitle}
                    className="ml-2 inline-flex items-center gap-1 text-xs font-normal text-primary hover:text-primary/80 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    自动生成
                  </button>
                )}
              </label>
              <input
                type="text"
                value={formState.title}
                onChange={handleTitleChange}
                placeholder="请输入记录标题"
                className={cn(
                  'w-full px-3 py-2.5 text-sm rounded-lg border bg-white text-slate-700 placeholder:text-slate-400',
                  'focus:outline-none focus:ring-2 transition-all',
                  errors.title
                    ? 'border-rose-300 focus:ring-rose-200 focus:border-rose-400'
                    : 'border-slate-200 focus:ring-primary/20 focus:border-primary',
                )}
              />
              <FieldError message={errors.title} />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                <Calendar className="w-3.5 h-3.5 inline mr-1 text-slate-400" />
                发生日期
                <span className="text-rose-500 ml-0.5">*</span>
              </label>
              <input
                type="date"
                value={formState.date}
                onChange={(e) => updateField('date', e.target.value)}
                className={cn(
                  'w-full px-3 py-2.5 text-sm rounded-lg border bg-white text-slate-700',
                  'focus:outline-none focus:ring-2 transition-all',
                  errors.date
                    ? 'border-rose-300 focus:ring-rose-200 focus:border-rose-400'
                    : 'border-slate-200 focus:ring-primary/20 focus:border-primary',
                )}
              />
              <FieldError message={errors.date} />
            </div>

            <div>
              <div className="flex items-center justify-between mb-3">
                <SectionHeader title="发生时段" required />
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                      共 {formState.timeSlots.length} 段 · 合计
                    </div>
                    <div className="text-base font-bold text-primary">
                      {getDurationText(formState.durationMinutes)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={addTimeSlot}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-primary/30 text-primary text-xs font-medium hover:bg-primary/5 hover:border-primary/50 transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    添加时段
                  </button>
                </div>
              </div>
              <FieldError message={errors.timeSlots} />
              <div className="space-y-2.5">
                {formState.timeSlots.map((slot, index) => (
                  <TimeSlotRow
                    key={slot.id}
                    slot={slot}
                    index={index}
                    canRemove={formState.timeSlots.length > 1}
                  />
                ))}
              </div>
              <div className="mt-3 p-3 rounded-xl bg-gradient-to-r from-primary/5 via-accent/5 to-primary/5 border border-slate-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Timer className="w-3.5 h-3.5 text-primary" />
                    <span>
                      {formState.timeSlots.length > 1 ? (
                        <>
                          时段分布：{formatTimeSlotsText(formState.timeSlots)}
                        </>
                      ) : (
                        '可添加多个不连续的时段，系统会自动累加总时长'
                      )}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-primary">
                    总计：{formState.durationMinutes} 分钟
                  </div>
                </div>
              </div>
            </div>
          </div>

        <div className="card-base p-5 space-y-5">
          <SectionHeader title="噪音类型" required />
          <NoiseTypePicker
            value={formState.noiseType}
            onChange={(t) => updateField('noiseType', t)}
          />
        </div>

        <div className="card-base p-5 space-y-5">
          <SectionHeader title="噪音强度" required />
          <IntensitySlider
            value={formState.intensity}
            onChange={(n) => updateField('intensity', n)}
          />
        </div>

        <div className="card-base p-5 space-y-5">
          <SectionHeader title="来源位置" />
          <LocationPicker
            value={formState.location}
            onChange={(l) => updateField('location', l)}
          />
        </div>

        <div className="card-base p-5 space-y-5">
          <SectionHeader title="生活影响" />
          <ImpactTagPicker
            selectedIds={formState.impactTagIds}
            onChange={(ids) => updateField('impactTagIds', ids)}
          />
        </div>

        <div className="card-base p-5 space-y-5">
          <SectionHeader title="详细描述" />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              <FileText className="w-3.5 h-3.5 inline mr-1 text-slate-400" />
              情况描述
            </label>
            <textarea
              value={formState.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="请详细描述噪音的情况，如具体发生了什么、对您造成了哪些影响等..."
              rows={4}
              className={cn(
                'w-full px-3 py-2.5 text-sm rounded-lg border bg-white text-slate-700 placeholder:text-slate-400',
                'focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none transition-all',
              )}
            />
          </div>
        </div>

        {isEditing && editingRecord && (
          <div className="card-base p-5 space-y-5">
            <SectionHeader title="证据材料" />
            <EvidenceUploader recordId={editingRecord.id} />
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={handleCancel}>
            取消
          </Button>
          <Button type="submit" variant="primary">
            {isEditing ? '更新记录' : '保存记录'}
          </Button>
        </div>
      </form>
    </>
  );
};

RecordForm.displayName = 'RecordForm';

export default RecordForm;
