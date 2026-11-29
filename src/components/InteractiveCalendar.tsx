import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  FileText,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  ClinicUnit,
} from '../types.ts';

interface DoctorOption {
  id: string;
  name: string;
  specialty: string;
  crm: string;
}

interface InteractiveCalendarProps {
  appointments: Appointment[];
  doctors: DoctorOption[];
  units: ClinicUnit[];
  selectedDoctorFilter: string;
  selectedUnitFilter: string;
  canAccessEhr: boolean;
  lastSyncedAt: string;
  onStatusChange: (appointmentId: string, status: AppointmentStatus) => Promise<void>;
  onUpdateAppointment: (
    appointmentId: string,
    payload: {
      doctorId: string;
      unitId?: string;
      date: string;
      time: string;
      type: AppointmentType;
      status: AppointmentStatus;
      durationMin: number;
      isOverbook: boolean;
      notes: string;
    },
  ) => Promise<void>;
  onQuickCreateSlot: (date: string, time?: string, doctorId?: string) => void;
  onOpenEhr: (patientId: string, appointmentId?: string) => void;
  onRefresh: () => Promise<void>;
}

const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const TIME_SLOTS = [
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
  '17:30',
  '18:00',
];

const STATUS_STYLE: Record<
  AppointmentStatus,
  { label: string; dot: string; cardBg: string; border: string; text: string }
> = {
  agendado: {
    label: 'Agendado',
    dot: 'bg-slate-400',
    cardBg: 'bg-slate-50',
    border: 'border-slate-200',
    text: 'text-slate-700',
  },
  confirmado: {
    label: 'Confirmado',
    dot: 'bg-emerald-500',
    cardBg: 'bg-emerald-50/70',
    border: 'border-emerald-200',
    text: 'text-emerald-800',
  },
  aguardando: {
    label: 'Aguardando',
    dot: 'bg-amber-500',
    cardBg: 'bg-amber-50/80',
    border: 'border-amber-200',
    text: 'text-amber-800',
  },
  em_atendimento: {
    label: 'Em atendimento',
    dot: 'bg-[#0EA5E9]',
    cardBg: 'bg-sky-50',
    border: 'border-sky-200',
    text: 'text-[#0284C7]',
  },
  concluido: {
    label: 'Concluído',
    dot: 'bg-emerald-600',
    cardBg: 'bg-emerald-50/40',
    border: 'border-emerald-200/80',
    text: 'text-emerald-900',
  },
  cancelado: {
    label: 'Cancelado',
    dot: 'bg-red-400',
    cardBg: 'bg-red-50/50',
    border: 'border-red-200',
    text: 'text-red-700 line-through',
  },
  falta: {
    label: 'Falta',
    dot: 'bg-slate-400',
    cardBg: 'bg-slate-100/70',
    border: 'border-slate-200',
    text: 'text-slate-500',
  },
};

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoNoon(iso: string): Date {
  return new Date(`${iso}T12:00:00`);
}

function formatDatePtBR(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatMonthTitle(cursorIso: string): string {
  const d = parseIsoNoon(cursorIso);
  const label = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function InteractiveCalendar({
  appointments,
  doctors,
  units,
  selectedDoctorFilter,
  selectedUnitFilter,
  canAccessEhr,
  lastSyncedAt,
  onStatusChange,
  onUpdateAppointment,
  onQuickCreateSlot,
  onOpenEhr,
  onRefresh,
}: InteractiveCalendarProps) {
  const todayIso = toIsoDate(new Date());
  const [calMode, setCalMode] = useState<'month' | 'week' | 'day'>('month');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [cursorDate, setCursorDate] = useState<string>(todayIso);

  // Edit / Confirm Modal state
  const [editingApt, setEditingApt] = useState<Appointment | null>(null);
  const [editDoctorId, setEditDoctorId] = useState('');
  const [editUnitId, setEditUnitId] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editType, setEditType] = useState<AppointmentType>('Primeira Consulta');
  const [editStatus, setEditStatus] = useState<AppointmentStatus>('confirmado');
  const [editDuration, setEditDuration] = useState(30);
  const [editOverbook, setEditOverbook] = useState(false);
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const visibleAppointments = useMemo(() => {
    return appointments
      .filter((a) => {
        if (selectedDoctorFilter !== 'all' && a.doctorId !== selectedDoctorFilter) return false;
        if (selectedUnitFilter !== 'all' && a.unitId !== selectedUnitFilter) return false;
        return true;
      })
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [appointments, selectedDoctorFilter, selectedUnitFilter]);

  const appointmentsByDate = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const apt of visibleAppointments) {
      const list = map.get(apt.date) || [];
      list.push(apt);
      map.set(apt.date, list);
    }
    return map;
  }, [visibleAppointments]);

  // 42-cell month grid starting Sunday
  const monthDays = useMemo(() => {
    const base = parseIsoNoon(cursorDate);
    const year = base.getFullYear();
    const month = base.getMonth();
    const firstDay = new Date(year, month, 1, 12, 0, 0);
    const startOffset = firstDay.getDay();
    const gridStart = new Date(year, month, 1 - startOffset, 12, 0, 0);

    return Array.from({ length: 42 }, (_, idx) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + idx);
      const iso = toIsoDate(d);
      return {
        iso,
        dayNumber: d.getDate(),
        inCurrentMonth: d.getMonth() === month,
      };
    });
  }, [cursorDate]);

  // 7-day week array starting Sunday of selectedDate
  const weekDays = useMemo(() => {
    const base = parseIsoNoon(selectedDate);
    const startOffset = base.getDay();
    const sunday = new Date(base);
    sunday.setDate(base.getDate() - startOffset);
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + idx);
      return {
        iso: toIsoDate(d),
        label: WEEKDAYS_SHORT[d.getDay()],
        dayNumber: d.getDate(),
      };
    });
  }, [selectedDate]);

  function handleNavigatePeriod(dir: -1 | 1) {
    if (calMode === 'month') {
      const d = parseIsoNoon(cursorDate);
      d.setDate(1);
      d.setMonth(d.getMonth() + dir);
      const nextIso = toIsoDate(d);
      setCursorDate(nextIso);
    } else if (calMode === 'week') {
      const d = parseIsoNoon(selectedDate);
      d.setDate(d.getDate() + dir * 7);
      const nextIso = toIsoDate(d);
      setSelectedDate(nextIso);
      setCursorDate(nextIso);
    } else {
      const d = parseIsoNoon(selectedDate);
      d.setDate(d.getDate() + dir);
      const nextIso = toIsoDate(d);
      setSelectedDate(nextIso);
      setCursorDate(nextIso);
    }
  }

  function handleJumpToday() {
    setSelectedDate(todayIso);
    setCursorDate(todayIso);
  }

  function openEditModal(apt: Appointment) {
    setEditingApt(apt);
    setEditDoctorId(apt.doctorId);
    setEditUnitId(apt.unitId || '');
    setEditDate(apt.date);
    setEditTime(apt.time);
    setEditType(apt.type);
    setEditStatus(apt.status);
    setEditDuration(apt.durationMin || 30);
    setEditOverbook(Boolean(apt.isOverbook));
    setEditNotes(apt.notes || '');
    setEditError('');
  }

  async function handleQuickStatus(aptId: string, nextStatus: AppointmentStatus) {
    setBusyActionId(aptId);
    try {
      await onStatusChange(aptId, nextStatus);
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleSubmitEdit(overrideStatus?: AppointmentStatus) {
    if (!editingApt) return;
    setEditError('');
    setSavingEdit(true);
    try {
      await onUpdateAppointment(editingApt.id, {
        doctorId: editDoctorId,
        unitId: editUnitId || undefined,
        date: editDate,
        time: editTime,
        type: editType,
        status: overrideStatus || editStatus,
        durationMin: editDuration,
        isOverbook: editOverbook,
        notes: editNotes,
      });
      setEditingApt(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Não foi possível salvar alterações.');
    } finally {
      setSavingEdit(false);
    }
  }

  const editSlotConflict = useMemo(() => {
    if (!editingApt || !editDoctorId || !editDate || !editTime) return null;
    if (editStatus === 'cancelado' || editStatus === 'falta' || editOverbook) return null;
    const conflict = appointments.find(
      (a) =>
        a.id !== editingApt.id &&
        a.doctorId === editDoctorId &&
        a.date === editDate &&
        a.time === editTime &&
        a.status !== 'cancelado' &&
        a.status !== 'falta',
    );
    if (conflict) return `Conflito com ${conflict.patientNameSnapshot} neste mesmo horário.`;
    return null;
  }, [editingApt, editDoctorId, editDate, editTime, editStatus, editOverbook, appointments]);

  const selectedDayAppointments = appointmentsByDate.get(selectedDate) || [];
  const preferredDoctorForQuickCreate =
    selectedDoctorFilter !== 'all' ? selectedDoctorFilter : undefined;

  return (
    <div className="space-y-4">
      {/* Calendar Header Toolbar */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => handleNavigatePeriod(-1)}
              aria-label="Período anterior"
              className="p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 border-r border-slate-200 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleJumpToday}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => handleNavigatePeriod(1)}
              aria-label="Próximo período"
              className="p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 border-l border-slate-200 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 tracking-tight">
              {calMode === 'day'
                ? `${WEEKDAYS_SHORT[parseIsoNoon(selectedDate).getDay()]}, ${formatDatePtBR(selectedDate)}`
                : formatMonthTitle(calMode === 'month' ? cursorDate : selectedDate)}
            </h2>
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span>Clique em qualquer dia ou horário livre para agendar</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Atualizado {lastSyncedAt || 'agora'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1">
            {(
              [
                ['month', 'Mês'],
                ['week', 'Semana'],
                ['day', 'Dia'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setCalMode(mode)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  calMode === mode
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void onRefresh()}
            title="Sincronizar agenda agora"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Sincronizar</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onQuickCreateSlot(selectedDate, undefined, preferredDoctorForQuickCreate)
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Agendar em {formatDatePtBR(selectedDate).slice(0, 5)}</span>
          </button>
        </div>
      </div>

      {/* MONTH VIEW + DAY INSPECTOR SIDEBAR */}
      {calMode === 'month' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* 7-column Month Calendar */}
          <div className="xl:col-span-8 bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
              {WEEKDAYS_SHORT.map((day) => (
                <div
                  key={day}
                  className="py-2.5 text-center text-xs font-semibold text-slate-600 uppercase tracking-wider"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
              {monthDays.map((cell) => {
                const dayApts = appointmentsByDate.get(cell.iso) || [];
                const activeCount = dayApts.filter(
                  (a) => a.status !== 'cancelado' && a.status !== 'falta',
                ).length;
                const isSelected = cell.iso === selectedDate;
                const isToday = cell.iso === todayIso;

                return (
                  <div
                    key={cell.iso}
                    onClick={() => setSelectedDate(cell.iso)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedDate(cell.iso);
                      }
                    }}
                    className={`group min-h-[104px] sm:min-h-[118px] p-1.5 sm:p-2 text-left transition-colors cursor-pointer flex flex-col ${
                      !cell.inCurrentMonth ? 'bg-slate-50/50 text-slate-400' : 'bg-white'
                    } ${isSelected ? 'ring-2 ring-inset ring-[#0EA5E9] bg-sky-50/30' : 'hover:bg-slate-50/70'}`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 text-xs font-mono font-semibold rounded-md tabular-nums ${
                          isToday
                            ? 'bg-[#0EA5E9] text-white'
                            : isSelected
                              ? 'text-[#0284C7]'
                              : cell.inCurrentMonth
                                ? 'text-slate-800'
                                : 'text-slate-400'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>

                      <button
                        type="button"
                        aria-label={`Novo agendamento em ${formatDatePtBR(cell.iso)}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDate(cell.iso);
                          onQuickCreateSlot(cell.iso, undefined, preferredDoctorForQuickCreate);
                        }}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-[#0284C7] hover:bg-sky-50 transition-all"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="space-y-1 flex-1 overflow-hidden">
                      {dayApts.slice(0, 3).map((apt) => {
                        const st = STATUS_STYLE[apt.status];
                        return (
                          <button
                            key={apt.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDate(cell.iso);
                              openEditModal(apt);
                            }}
                            title={`${apt.time} · ${apt.patientNameSnapshot} (${st.label})`}
                            className={`w-full text-left px-1.5 py-0.5 rounded border text-[11px] leading-tight flex items-center gap-1 truncate transition-colors hover:brightness-95 ${st.cardBg} ${st.border} ${st.text}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`}
                              aria-hidden="true"
                            />
                            <span className="font-mono font-semibold shrink-0 tabular-nums">
                              {apt.time}
                            </span>
                            <span className="truncate">{apt.patientNameSnapshot.split(' ')[0]}</span>
                          </button>
                        );
                      })}
                      {dayApts.length > 3 && (
                        <p className="text-[10px] font-medium text-[#0284C7] px-1">
                          +{dayApts.length - 3} consulta(s)
                        </p>
                      )}
                      {dayApts.length === 0 && activeCount === 0 && (
                        <span className="hidden sm:inline-block text-[10px] text-slate-300 px-1">
                          &nbsp;
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Day Inspector Sidebar */}
          <div className="xl:col-span-4 bg-white border border-slate-200/80 rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-medium text-[#0284C7]">
                  {selectedDate === todayIso ? 'Agenda de Hoje' : 'Dia Selecionado'}
                </p>
                <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                  {WEEKDAYS_SHORT[parseIsoNoon(selectedDate).getDay()]},{' '}
                  {formatDatePtBR(selectedDate)}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedDayAppointments.length} agendamento(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onQuickCreateSlot(selectedDate, undefined, preferredDoctorForQuickCreate)
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg shrink-0 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Novo
              </button>
            </div>

            {selectedDayAppointments.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <Calendar className="w-7 h-7 text-slate-300 mx-auto" aria-hidden="true" />
                <p className="text-xs text-slate-500">
                  Nenhuma consulta marcada para {formatDatePtBR(selectedDate)}.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onQuickCreateSlot(selectedDate, '09:00', preferredDoctorForQuickCreate)
                  }
                  className="text-xs font-semibold text-[#0284C7] hover:underline"
                >
                  + Agendar consulta às 09:00
                </button>
              </div>
            ) : (
              <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                {selectedDayAppointments.map((apt) => {
                  const st = STATUS_STYLE[apt.status];
                  const isBusy = busyActionId === apt.id;
                  return (
                    <div
                      key={apt.id}
                      className={`p-3.5 rounded-xl border space-y-2.5 ${st.cardBg} ${st.border}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              {apt.time}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-mono text-slate-500">{apt.protocolCode}</span>
                            {apt.isOverbook && (
                              <>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span className="text-[11px] font-medium text-amber-700">
                                  Encaixe
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
                            {apt.patientNameSnapshot}
                          </p>
                          <p className="text-xs text-slate-600 truncate">
                            {apt.doctorNameSnapshot} · {apt.type}
                          </p>
                        </div>

                        <span className={`text-[11px] font-semibold shrink-0 ${st.text}`}>
                          {st.label}
                        </span>
                      </div>

                      {apt.notes && (
                        <p className="text-xs text-slate-600 bg-white/80 border border-slate-200/70 rounded-lg px-2.5 py-1.5">
                          {apt.notes}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/60">
                        {apt.status === 'agendado' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickStatus(apt.id, 'confirmado')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors disabled:opacity-60"
                          >
                            <Check className="w-3 h-3" aria-hidden="true" />
                            Confirmar
                          </button>
                        )}
                        {(apt.status === 'agendado' || apt.status === 'confirmado') && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickStatus(apt.id, 'aguardando')}
                            className="px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-100/80 hover:bg-amber-200/80 rounded-md transition-colors disabled:opacity-60"
                          >
                            Check-in
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(apt)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors"
                        >
                          <Edit3 className="w-3 h-3" aria-hidden="true" />
                          Editar
                        </button>
                        {canAccessEhr && (
                          <button
                            type="button"
                            onClick={() => onOpenEhr(apt.patientId, apt.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0284C7] bg-white border border-sky-200 hover:bg-sky-50 rounded-md transition-colors ml-auto"
                          >
                            <FileText className="w-3 h-3" aria-hidden="true" />
                            Prontuário
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* WEEK INTERACTIVE TIME GRID */}
      {calMode === 'week' && (
        <div className="bg-white border border-slate-200/80 rounded-2xl overflow-x-auto">
          <div className="min-w-[820px]">
            <div className="grid grid-cols-8 border-b border-slate-200 bg-slate-50/80">
              <div className="py-3 px-3 text-xs font-semibold text-slate-500 border-r border-slate-200">
                Horário
              </div>
              {weekDays.map((wd) => {
                const isToday = wd.iso === todayIso;
                const isSel = wd.iso === selectedDate;
                return (
                  <button
                    key={wd.iso}
                    type="button"
                    onClick={() => setSelectedDate(wd.iso)}
                    className={`py-2.5 px-2 text-center border-r border-slate-100 last:border-r-0 transition-colors ${
                      isSel ? 'bg-sky-50/70' : 'hover:bg-slate-100/60'
                    }`}
                  >
                    <p className="text-[11px] font-medium text-slate-500 uppercase">{wd.label}</p>
                    <p
                      className={`text-sm font-mono font-semibold mt-0.5 inline-flex items-center justify-center w-7 h-7 rounded-md ${
                        isToday ? 'bg-[#0EA5E9] text-white' : 'text-slate-900'
                      }`}
                    >
                      {wd.dayNumber}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="divide-y divide-slate-100">
              {TIME_SLOTS.map((slotTime) => (
                <div key={slotTime} className="grid grid-cols-8">
                  <div className="py-2.5 px-3 text-xs font-mono text-slate-500 border-r border-slate-200 bg-slate-50/40 tabular-nums">
                    {slotTime}
                  </div>
                  {weekDays.map((wd) => {
                    const slotApts = (appointmentsByDate.get(wd.iso) || []).filter(
                      (a) => a.time === slotTime,
                    );

                    return (
                      <div
                        key={`${wd.iso}-${slotTime}`}
                        className="p-1 border-r border-slate-100 last:border-r-0 min-h-[54px] flex flex-col gap-1"
                      >
                        {slotApts.map((apt) => {
                          const st = STATUS_STYLE[apt.status];
                          return (
                            <button
                              key={apt.id}
                              type="button"
                              onClick={() => openEditModal(apt)}
                              className={`w-full text-left p-1.5 rounded-lg border text-[11px] transition-colors hover:brightness-95 ${st.cardBg} ${st.border} ${st.text}`}
                            >
                              <p className="font-semibold truncate">{apt.patientNameSnapshot}</p>
                              <p className="text-[10px] opacity-80 truncate">
                                {apt.doctorNameSnapshot} · {st.label}
                              </p>
                            </button>
                          );
                        })}

                        {slotApts.length === 0 && (
                          <button
                            type="button"
                            aria-label={`Agendar em ${formatDatePtBR(wd.iso)} às ${slotTime}`}
                            onClick={() =>
                              onQuickCreateSlot(wd.iso, slotTime, preferredDoctorForQuickCreate)
                            }
                            className="w-full flex-1 rounded-md text-[11px] text-transparent hover:text-[#0284C7] hover:bg-sky-50/70 transition-colors flex items-center justify-center"
                          >
                            + Agendar
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* DAY INTERACTIVE TIMELINE */}
      {calMode === 'day' && (
        <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden divide-y divide-slate-100">
          {TIME_SLOTS.map((slotTime) => {
            const slotApts = selectedDayAppointments.filter((a) => a.time === slotTime);

            return (
              <div
                key={slotTime}
                className="flex flex-col sm:flex-row sm:items-stretch hover:bg-slate-50/40 transition-colors"
              >
                <div className="sm:w-24 px-4 py-3 text-xs font-mono font-semibold text-slate-600 bg-slate-50/60 sm:border-r border-slate-100 flex items-center gap-1.5 tabular-nums shrink-0">
                  <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  {slotTime}
                </div>

                <div className="flex-1 p-3 flex flex-wrap items-center gap-2.5">
                  {slotApts.map((apt) => {
                    const st = STATUS_STYLE[apt.status];
                    const isBusy = busyActionId === apt.id;
                    return (
                      <div
                        key={apt.id}
                        className={`flex-1 min-w-[260px] p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${st.cardBg} ${st.border}`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-slate-900 truncate">
                              {apt.patientNameSnapshot}
                            </span>
                            <span className="font-mono text-slate-500">{apt.protocolCode}</span>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 truncate">
                            {apt.doctorNameSnapshot} · {apt.type} · {st.label}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {apt.status === 'agendado' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleQuickStatus(apt.id, 'confirmado')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors"
                            >
                              <Check className="w-3 h-3" aria-hidden="true" />
                              Confirmar
                            </button>
                          )}
                          {(apt.status === 'agendado' || apt.status === 'confirmado') && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleQuickStatus(apt.id, 'aguardando')}
                              className="px-2.5 py-1 text-xs font-medium text-amber-800 bg-amber-100 hover:bg-amber-200 rounded-md transition-colors"
                            >
                              Check-in
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(apt)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors"
                          >
                            <Edit3 className="w-3 h-3" aria-hidden="true" />
                            Editar
                          </button>
                          {canAccessEhr && (
                            <button
                              type="button"
                              onClick={() => onOpenEhr(apt.patientId, apt.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0284C7] bg-white border border-sky-200 hover:bg-sky-50 rounded-md transition-colors"
                            >
                              <FileText className="w-3 h-3" aria-hidden="true" />
                              Prontuário
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {slotApts.length === 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onQuickCreateSlot(selectedDate, slotTime, preferredDoctorForQuickCreate)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-[#0284C7] hover:bg-sky-50 rounded-lg border border-dashed border-slate-200 hover:border-sky-200 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Horário livre — clique para agendar
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* EDIT & CONFIRM APPOINTMENT MODAL */}
      {editingApt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Editar e confirmar agendamento"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-slate-200/80 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-xl my-8">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-mono text-[#0284C7]">{editingApt.protocolCode}</p>
                <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                  Editar & Confirmar Agendamento
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Paciente: <strong className="text-slate-900">{editingApt.patientNameSnapshot}</strong> ·{' '}
                  <span className="font-mono">{editingApt.patientPhoneSnapshot}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingApt(null)}
                aria-label="Fechar janela de edição"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitEdit();
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Profissional *
                  </label>
                  <select
                    required
                    value={editDoctorId}
                    onChange={(e) => setEditDoctorId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.specialty})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unidade
                  </label>
                  <select
                    value={editUnitId}
                    onChange={(e) => setEditUnitId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                  >
                    <option value="">Unidade principal</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Horário *
                  </label>
                  <input
                    type="time"
                    required
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tipo de Atendimento
                  </label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as AppointmentType)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                  >
                    <option value="Primeira Consulta">Primeira Consulta</option>
                    <option value="Retorno">Retorno</option>
                    <option value="Exame">Exame</option>
                    <option value="Urgência">Urgência</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as AppointmentStatus)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                  >
                    <option value="agendado">Agendado</option>
                    <option value="confirmado">Confirmado</option>
                    <option value="aguardando">Aguardando na recepção</option>
                    <option value="em_atendimento">Em atendimento</option>
                    <option value="concluido">Concluído</option>
                    <option value="cancelado">Cancelado</option>
                    <option value="falta">Falta</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Duração (minutos)
                  </label>
                  <select
                    value={editDuration}
                    onChange={(e) => setEditDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                  >
                    <option value={15}>15 min</option>
                    <option value={20}>20 min</option>
                    <option value={30}>30 min</option>
                    <option value={45}>45 min</option>
                    <option value={60}>60 min</option>
                  </select>
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editOverbook}
                      onChange={(e) => setEditOverbook(e.target.checked)}
                      className="rounded border-slate-300 text-[#0EA5E9] focus:ring-[#0EA5E9]"
                    />
                    Permitir encaixe neste horário
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Observações da Recepção / Triagem
                </label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Instruções, preparo ou observações clínicas..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                />
              </div>

              {editSlotConflict && (
                <div className="p-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg">
                  {editSlotConflict}
                </div>
              )}

              {editError && (
                <div
                  role="alert"
                  className="p-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg"
                >
                  {editError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  {canAccessEhr && (
                    <button
                      type="button"
                      onClick={() => {
                        const pid = editingApt.patientId;
                        const aid = editingApt.id;
                        setEditingApt(null);
                        onOpenEhr(pid, aid);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      Prontuário
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingApt(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                  >
                    Cancelar
                  </button>
                  {editingApt.status !== 'confirmado' && (
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => void handleSubmitEdit('confirmado')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      {savingEdit ? 'Salvando...' : 'Confirmar Consulta'}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0EA5E9] hover:bg-[#0284C7] rounded-lg transition-colors disabled:opacity-60"
                  >
                    {savingEdit ? 'Salvando...' : 'Salvar Alterações'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
