import React, { useState, useRef, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Settings as SettingsIcon, LogOut, Download, FileText, Activity, Droplet, Thermometer, Weight,
  Upload, Database, AlertOctagon, CalendarRange, SlidersHorizontal, X, Check,
  Sparkles, Crown, ArrowRight, Search, ChevronDown
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { Chart, registerables } from 'chart.js';
import type { VitalsRecord, GlucoseRecord } from '../utils/evaluators';
import { api, type WeightRecord, type ReportRecord, type ProfileRecord } from '../utils/api';
import { evaluateBP, evaluateGlucose } from '../utils/evaluators';
import { 
  parseAllReportParameters, 
  getLatestReportsByType, 
  getReportTypeFromRecord, 
  getNormalRange
} from '../utils/reportUtils';

Chart.register(...registerables);

/**
 * Renders a Chart.js configuration to an offscreen canvas and returns a PNG data URL.
 * This is used to embed charts into the PDF without needing the Analytics component to be mounted.
 */
function renderChartToPng(config: ConstructorParameters<typeof Chart>[1], width = 800, height = 280): Promise<string> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) { resolve(''); return; }
    const chart = new Chart(ctx, config as any);
    // Chart.js renders synchronously in this context, but we give it a tick to settle
    setTimeout(() => {
      const dataUrl = canvas.toDataURL('image/png');
      chart.destroy();
      canvas.remove();
      resolve(dataUrl);
    }, 100);
  });
}

type ExportPreset = '7days' | '30days' | '90days' | '1year' | 'all' | 'custom';

const fmtDT = (ts: string) => {
  const d = new Date(ts);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' ' +
    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const isWithinRange = (timestamp: string, from: Date, to: Date) => {
  const logDate = new Date(timestamp);
  return logDate >= from && logDate <= to;
};

const filterByRange = <T extends { timestamp: string }>(records: T[], from: Date, to: Date) =>
  records
    .filter(r => isWithinRange(r.timestamp, from, to))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

const countByRange = <T extends { timestamp: string }>(records: T[], from: Date, to: Date) =>
  records.filter(r => isWithinRange(r.timestamp, from, to)).length;

const toDateInputValue = (d: Date) => d.toISOString().slice(0, 10);

const PRESET_DAYS: Record<Exclude<ExportPreset, 'all' | 'custom'>, number> = {
  '7days': 7,
  '30days': 30,
  '90days': 90,
  '1year': 365,
};

const displayOrNA = (value: string | number | undefined | null) => {
  if (value === undefined || value === null || value === '') return 'N/A';
  return String(value);
};

const PDF_THEME = {
  brand: [12, 35, 48] as const,
  accent: [0, 156, 246] as const,
  accentLight: [235, 248, 255] as const,
  surface: [247, 251, 253] as const,
  border: [203, 220, 230] as const,
  text: [25, 41, 52] as const,
  muted: [86, 105, 116] as const,
  white: [255, 255, 255] as const,
  chartText: '#566974',
  chartGrid: 'rgba(12, 35, 48, 0.1)',
};

interface SettingsProps {
  vitals: VitalsRecord[];
  glucose: GlucoseRecord[];
  weights: WeightRecord[];
  reports: ReportRecord[];
  allLogs: any[];
  userEmail: string;
  onLogout: () => void;
  onRefreshData: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'danger' | 'warning' | 'info') => void;
  isPremium?: boolean;
  onOpenUpgrade?: (feature: string) => void;
}

export const Settings: React.FC<SettingsProps> = ({
  vitals,
  glucose,
  weights,
  reports,
  userEmail,
  onLogout,
  onRefreshData,
  showToast,
  isPremium = false,
  onOpenUpgrade
}) => {
  const [resetConfirm, setResetConfirm] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  // ── Export period state ──────────────────────────────────────────────────────
  const [exportPreset, setExportPreset] = useState<ExportPreset>('7days');
  const today = toDateInputValue(new Date());
  const sevenDaysAgo = toDateInputValue(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));
  const [customFrom, setCustomFrom] = useState(sevenDaysAgo);
  const [customTo, setCustomTo] = useState(today);

  // ── Export parameter selection state ──────────────────────────────────────────
  const [pdfIncludes, setPdfIncludes] = useState({
    vitals: true,
    temperature: true,
    glucose: true,
    weight: true,
    reports: true
  });
  const [showSectionsModal, setShowSectionsModal] = useState(false);
  const sectionsTriggerRef = useRef<HTMLButtonElement>(null);
  const sectionsCloseRef = useRef<HTMLButtonElement>(null);
  const [reportSearch, setReportSearch] = useState('');
  const [collapsedReportDates, setCollapsedReportDates] = useState<Set<string>>(() => new Set());
  const [expandedReportCategories, setExpandedReportCategories] = useState<Set<string>>(() => new Set());

  // Selected medical report IDs for PDF export
  const [selectedReportIds, setSelectedReportIds] = useState<string[]>(() => reports.map(r => r.id));

  // Sync selectedReportIds when reports change
  useEffect(() => {
    setSelectedReportIds(prev => {
      const valid = prev.filter(id => reports.some(r => r.id === id));
      if (valid.length === 0 && reports.length > 0) {
        return reports.map(r => r.id);
      }
      return valid;
    });
  }, [reports]);

  useEffect(() => {
    if (!showSectionsModal) return;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const rootOverflow = document.documentElement.style.overflow;
    const bodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowSectionsModal(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    sectionsCloseRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.documentElement.style.overflow = rootOverflow;
      document.body.style.overflow = bodyOverflow;
      returnFocus?.focus();
    };
  }, [showSectionsModal]);

  const handleSelectAllReports = () => {
    setSelectedReportIds(reports.map(r => r.id));
  };

  const handleSelectLatestReportsOnly = () => {
    const latest = getLatestReportsByType(reports);
    setSelectedReportIds(latest.map(r => r.id));
  };

  const handleDeselectAllReports = () => {
    setSelectedReportIds([]);
  };

  const handleToggleReportSelection = (id: string) => {
    setSelectedReportIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleToggleReportGroup = (reportIds: string[]) => {
    setSelectedReportIds(prev => {
      const allSelected = reportIds.length > 0 && reportIds.every(id => prev.includes(id));
      if (allSelected) {
        // Deselect all reports for this date
        return prev.filter(id => !reportIds.includes(id));
      } else {
        // Select all reports for this date
        const next = new Set([...prev, ...reportIds]);
        return Array.from(next);
      }
    });
  };

  const exportRange = useMemo<{ from: Date; to: Date }>(() => {
    const to = new Date();
    to.setHours(23, 59, 59, 999);
    if (exportPreset === 'all') {
      return { from: new Date(0), to };
    }
    if (exportPreset === 'custom') {
      const from = new Date(customFrom);
      from.setHours(0, 0, 0, 0);
      const customToDate = new Date(customTo);
      customToDate.setHours(23, 59, 59, 999);
      return { from, to: customToDate };
    }
    const from = new Date();
    from.setDate(from.getDate() - PRESET_DAYS[exportPreset]);
    from.setHours(0, 0, 0, 0);
    return { from, to };
  }, [exportPreset, customFrom, customTo]);

  const exportRangeLabel = useMemo(() => {
    if (exportPreset === 'all') return 'All Time';
    return `${exportRange.from.toLocaleDateString()} - ${exportRange.to.toLocaleDateString()}`;
  }, [exportPreset, exportRange]);

  const exportRecordCounts = useMemo(() => ({
    vitals: countByRange(vitals, exportRange.from, exportRange.to),
    temperature: countByRange(
      vitals.filter(v => v.temperature !== null && v.temperature !== undefined && Number.isFinite(Number(v.temperature))),
      exportRange.from,
      exportRange.to
    ),
    glucose: countByRange(glucose, exportRange.from, exportRange.to),
    weight: countByRange(weights, exportRange.from, exportRange.to),
  }), [vitals, glucose, weights, exportRange]);
  const matchingReports = useMemo(() => {
    const query = reportSearch.trim().toLocaleLowerCase();
    return reports.filter(report =>
      !query || [report.title, getReportTypeFromRecord(report), report.notes]
        .some(value => value?.toLocaleLowerCase().includes(query))
    );
  }, [reports, reportSearch]);
  const selectedSectionCount = Object.values(pdfIncludes).filter(Boolean).length;

  const setAllPdfSections = (included: boolean) => {
    setPdfIncludes({
      vitals: included,
      temperature: included,
      glucose: included,
      weight: included,
      reports: included,
    });
  };

  // 1. Export PDF
  const handleExportPDF = async () => {
    let profile: ProfileRecord = {
      name: '', age: '', gender: '', bloodGroup: '', height: '', allergies: '', emergencyContact: '',
    };
    try {
      profile = await api.getProfile();
    } catch {
      // Continue with empty profile if fetch fails
    }

    const vitalsFiltered = filterByRange(vitals, exportRange.from, exportRange.to);
    const glucoseFiltered = filterByRange(glucose, exportRange.from, exportRange.to);
    const weightsFiltered = filterByRange(weights, exportRange.from, exportRange.to);
    const temperatureReadings = vitalsFiltered.filter(v =>
      v.temperature !== null && v.temperature !== undefined && Number.isFinite(Number(v.temperature))
    );
    const temperatureUnit = temperatureReadings[0]?.temperature_unit === 'F' ? 'F' : 'C';
    const convertTemperature = (reading: VitalsRecord) => {
      const value = Number(reading.temperature);
      if (temperatureUnit === 'F' && reading.temperature_unit !== 'F') return value * 9 / 5 + 32;
      if (temperatureUnit === 'C' && reading.temperature_unit === 'F') return (value - 32) * 5 / 9;
      return value;
    };
    const avgTemperature = temperatureReadings.length
      ? temperatureReadings.reduce((sum, reading) => sum + convertTemperature(reading), 0) / temperatureReadings.length
      : null;
    const selectedReportsToExport = pdfIncludes.reports
      ? reports
          .filter(r => selectedReportIds.includes(r.id))
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      : [];

    const hasContent = (pdfIncludes.vitals && vitalsFiltered.length > 0)
      || (pdfIncludes.temperature && temperatureReadings.length > 0)
      || (pdfIncludes.glucose && glucoseFiltered.length > 0)
      || (pdfIncludes.weight && weightsFiltered.length > 0)
      || selectedReportsToExport.length > 0
      || [profile.name, profile.age, profile.gender, profile.bloodGroup, profile.height, profile.allergies, profile.emergencyContact]
        .some(v => v?.trim());

    if (!hasContent) {
      showToast('No profile or health data available to export.', 'warning');
      return;
    }

    const periodLabel = exportRangeLabel;

    const doc = new jsPDF();
    let y = 20;

    const ensurePageSpace = (needed: number) => {
      if (y + needed > 280) {
        doc.addPage();
        y = 20;
      }
    };

    const drawSummaryBox = (title: string, lines: string[]) => {
        const boxWidth = 182;
        const padding = 6;

        const wrappedLines = lines.flatMap(line =>
            doc.splitTextToSize(line, boxWidth - padding * 2)
        );

        const boxHeight = 14 + wrappedLines.length * 6;

        ensurePageSpace(boxHeight + 4);

        doc.setFillColor(...PDF_THEME.accentLight);
        doc.setDrawColor(...PDF_THEME.border);
        doc.roundedRect(
        14,
        y,
        boxWidth,
        boxHeight,
        2,
        2,
        'FD'
        );

        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(...PDF_THEME.brand);
        doc.text(title, 14 + padding, y + 8);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(...PDF_THEME.text);

        let lineY = y + 16;
        wrappedLines.forEach(line => {
            doc.text(line, 14 + padding, lineY);
            lineY += 6;
        });

        y += boxHeight + 8;
    };

    const drawHeader = (title: string, cols: { name: string; x: number }[]) => {
      ensurePageSpace(20);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(...PDF_THEME.brand);
      doc.text(title, 14, y);
      y += 6;
      doc.setFillColor(...PDF_THEME.brand);
      doc.rect(14, y, 182, 7, 'F');
      doc.setFillColor(...PDF_THEME.accent);
      doc.rect(14, y + 6, 182, 1, 'F');
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...PDF_THEME.white);
      cols.forEach(c => doc.text(c.name, c.x, y + 5));
      y += 12;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...PDF_THEME.text);
    };

    const drawContinuationHeader = (title: string, cols: { name: string; x: number }[]) => {
      doc.addPage();
      y = 20;
      drawHeader(title, cols);
    };

    // Header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(...PDF_THEME.brand);

    doc.text("VITALDIARY HEALTH REPORT", 14, 20);

    doc.setDrawColor(...PDF_THEME.accent);
    doc.setLineWidth(1);
    doc.line(14, 24, 196, 24);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...PDF_THEME.muted);

    doc.text(
        `Generated on: ${new Date().toLocaleDateString()} | Reporting period: ${periodLabel}`,
        14,
        32
    );

    y = 45;

    // Patient summary
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...PDF_THEME.brand);
    doc.text("PATIENT SUMMARY", 14, y); 
    doc.setDrawColor(...PDF_THEME.accent);
    doc.line(14, y + 3, 196, y + 3);
    y += 12;
    
    const patientLines = [
      `Name:               ${displayOrNA(profile.name)}`,
      `Age / Gender:       ${displayOrNA(profile.age)} / ${displayOrNA(profile.gender)}`,
      `Blood Group:        ${displayOrNA(profile.bloodGroup)}`,
      `Height:             ${displayOrNA(profile.height)}`,
      `Allergies:          ${displayOrNA(profile.allergies)}`,
      `Emergency Contact:  ${displayOrNA(profile.emergencyContact)}`,
      `Account Email:      ${userEmail}`,
      `Report Period:      ${periodLabel}`,
    ];
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...PDF_THEME.text);
    patientLines.forEach(line => {
      ensurePageSpace(6);
      doc.text(line, 14, y);
      y += 6;
    });
    y += 8;

    // ─── Section 1: 30-day vitals ────────────────────────────────────────────

    if (pdfIncludes.vitals || pdfIncludes.temperature) {
    const includeVitals = pdfIncludes.vitals;
    const includeTemperature = pdfIncludes.temperature;
    const sectionTitle = includeVitals && includeTemperature
      ? 'VITALS & TEMPERATURE'
      : includeTemperature ? 'BODY TEMPERATURE' : 'VITALS';
    const sectionRows = includeVitals ? vitalsFiltered : temperatureReadings;
    const notesX = includeVitals ? (includeTemperature ? 169 : 165) : 120;
    const vitalsCols = [
      { name: "Date & Time", x: 16 },
      ...(includeVitals ? [
        { name: "BP mmHg", x: 60 },
        { name: "HR (bpm)", x: 88 },
        { name: "SpO2", x: 110 },
        { name: "Status", x: 128 },
      ] : []),
      ...(includeTemperature ? [{ name: "Temp", x: includeVitals ? 150 : 80 }] : []),
      { name: "Notes", x: notesX },
    ];

    const bpReadings = vitalsFiltered.filter(v => v.systolic != null && v.diastolic != null && !isNaN(Number(v.systolic)) && !isNaN(Number(v.diastolic)));
    const avgSysPeriod = bpReadings.length ? Math.round(bpReadings.reduce((a, b) => a + Number(b.systolic), 0) / bpReadings.length) : 0;
    const avgDiaPeriod = bpReadings.length ? Math.round(bpReadings.reduce((a, b) => a + Number(b.diastolic), 0) / bpReadings.length) : 0;
    const hrReadings = vitalsFiltered.filter(v => v.hr !== null && v.hr !== undefined && !isNaN(Number(v.hr)));
    const avgHrPeriod = hrReadings.length ? Math.round(hrReadings.reduce((a, b) => a + Number(b.hr), 0) / hrReadings.length) : 0;
    const spo2Readings = vitalsFiltered.filter(v => v.spo2 !== null && v.spo2 !== undefined);
    const avgSpo2Period = spo2Readings.length
      ? Math.round(spo2Readings.reduce((a, b) => a + Number(b.spo2 || 0), 0) / spo2Readings.length)
      : 0;
    const summaryLines: string[] = [];
    if (includeVitals) {
      summaryLines.push(
        `Average Blood Pressure:  ${avgSysPeriod ? `${avgSysPeriod}/${avgDiaPeriod} mmHg` : 'N/A'}`,
        `Average Heart Rate:      ${avgHrPeriod ? `${avgHrPeriod} bpm` : 'N/A'}`,
        `Average SpO2:            ${avgSpo2Period ? `${avgSpo2Period}%` : 'N/A'}`
      );
    }
    if (includeTemperature) {
      summaryLines.push(
        `Average Temperature:     ${avgTemperature !== null ? `${avgTemperature.toFixed(1)} °${temperatureUnit}` : 'N/A'}`
      );
    }
    drawSummaryBox(`${sectionTitle} SUMMARY — ${periodLabel} (${sectionRows.length} readings)`, summaryLines);

    // ── Vitals charts (BP, Heart Rate, SpO2 — three separate charts) ─────────
    if (isPremium && (
      (includeVitals && vitalsFiltered.length > 1) ||
      (includeTemperature && temperatureReadings.length > 1)
    )) {
      const vitalsChronological = [...vitalsFiltered].reverse();
      const vitalsLabels = vitalsChronological.map(v =>
        new Date(v.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      );
      const vChartOpts = (yLabel: string) => ({
        animation: false as const,
        responsive: false,
        plugins: { legend: { position: 'top' as const, labels: { color: PDF_THEME.chartText, font: { size: 13 } } } },
        scales: {
          x: { grid: { color: PDF_THEME.chartGrid }, ticks: { color: PDF_THEME.chartText, autoSkip: true, maxTicksLimit: 8, minRotation: 0, maxRotation: 0, font: { size: 10 } } },
          y: { grid: { color: PDF_THEME.chartGrid }, ticks: { color: PDF_THEME.chartText, font: { size: 10 } }, title: { display: true, text: yLabel, color: PDF_THEME.chartText, font: { size: 11 } } }
        }
      });

      // Blood Pressure chart
      const bpPng = includeVitals ? await renderChartToPng({
        type: 'line',
        data: {
          labels: vitalsLabels,
          datasets: [
            { label: 'Systolic (mmHg)', data: vitalsChronological.map(v => v.systolic ?? null), spanGaps: true, borderColor: 'rgb(220, 80, 80)', backgroundColor: 'rgba(220, 80, 80, 0.07)', fill: true, tension: 0.3, pointRadius: vitalsChronological.length > 30 ? 0 : 2, borderWidth: 2 },
            { label: 'Diastolic (mmHg)', data: vitalsChronological.map(v => v.diastolic ?? null), spanGaps: true, borderColor: 'rgb(79, 93, 200)', backgroundColor: 'rgba(79, 93, 200, 0.07)', fill: true, tension: 0.3, pointRadius: vitalsChronological.length > 30 ? 0 : 2, borderWidth: 2 },
          ]
        },
        options: vChartOpts('mmHg')
      }) : null;
      if (bpPng) {
        ensurePageSpace(70);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...PDF_THEME.brand);
        doc.text('Blood Pressure Trend', 14, y); y += 4;
        doc.addImage(bpPng, 'PNG', 14, y, 182, 60);
        y += 64;
      }

      // Heart Rate chart
      const hrData = vitalsChronological.map(v => (v.hr !== null && v.hr !== undefined ? v.hr : null));
      const hrPng = includeVitals && hrData.some(v => v !== null) ? await renderChartToPng({
        type: 'line',
        data: {
          labels: vitalsLabels,
          datasets: [
            { label: 'Heart Rate (bpm)', data: hrData, borderColor: 'rgb(220, 140, 40)', backgroundColor: 'rgba(220, 140, 40, 0.07)', fill: true, tension: 0.3, pointRadius: hrData.length > 30 ? 0 : 2, borderWidth: 2, spanGaps: true },
          ]
        },
        options: vChartOpts('bpm')
      }) : null;
      if (hrPng) {
        ensurePageSpace(70);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...PDF_THEME.brand);
        doc.text('Heart Rate Trend', 14, y); y += 4;
        doc.addImage(hrPng, 'PNG', 14, y, 182, 60);
        y += 64;
      }

      // SpO2 chart (only if data exists)
      const spo2Data = vitalsChronological.map(v => v.spo2 ?? null);
      if (includeVitals && spo2Data.some(v => v !== null)) {
        const spo2Png = await renderChartToPng({
          type: 'line',
          data: {
            labels: vitalsLabels,
            datasets: [
              { label: 'SpO₂ (%)', data: spo2Data, borderColor: 'rgb(60, 160, 180)', backgroundColor: 'rgba(60, 160, 180, 0.07)', fill: true, tension: 0.3, pointRadius: spo2Data.length > 30 ? 0 : 2, borderWidth: 2, spanGaps: false },
            ]
          },
          options: vChartOpts('%')
        });
        if (spo2Png) {
          ensurePageSpace(70);
          doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...PDF_THEME.brand);
          doc.text('Blood Oxygen (SpO₂) Trend', 14, y); y += 4;
          doc.addImage(spo2Png, 'PNG', 14, y, 182, 60);
          y += 64;
        }
      }

      if (includeTemperature && temperatureReadings.length > 1) {
        const temperatureChronological = [...temperatureReadings].reverse();
        const temperatureLabels = temperatureChronological.map(v =>
          new Date(v.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        );
        const temperatureData = temperatureChronological.map(convertTemperature);
        const temperaturePng = await renderChartToPng({
          type: 'line',
          data: {
            labels: temperatureLabels,
            datasets: [{
              label: `Temperature (°${temperatureUnit})`,
              data: temperatureData,
              borderColor: 'rgb(0, 156, 246)',
              backgroundColor: 'rgba(0, 156, 246, 0.08)',
              fill: true,
              tension: 0.3,
              pointRadius: temperatureData.length > 30 ? 0 : 2,
              borderWidth: 2,
            }]
          },
          options: vChartOpts(`°${temperatureUnit}`)
        });
        if (temperaturePng) {
          ensurePageSpace(70);
          doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...PDF_THEME.brand);
          doc.text('Body Temperature Trend', 14, y); y += 4;
          doc.addImage(temperaturePng, 'PNG', 14, y, 182, 60);
          y += 64;
        }
      }
    }


    drawHeader(`1. ${sectionTitle} (${periodLabel})`, vitalsCols);

    if (sectionRows.length === 0) {
      doc.text(`No selected readings recorded in the selected period.`, 16, y); y += 10;
    } else {
      sectionRows.forEach(v => {
        if (y + 7 > 280) drawContinuationHeader(`1. ${sectionTitle} (Cont.)`, vitalsCols);
        doc.setFontSize(8);
        const bpStatus = includeVitals && v.systolic != null && v.diastolic != null
          ? evaluateBP(v.systolic, v.diastolic).status
              .replace("Stage 1 Hypertension", "Stage 1 HTN")
              .replace("Stage 2 Hypertension", "Stage 2 HTN")
              .replace("Hypertensive Crisis", "Crisis")
          : '--';
        const noteLines = doc.splitTextToSize(v.notes || '', 196 - notesX).slice(0, 2);
        doc.text(fmtDT(v.timestamp), 16, y);
        if (includeVitals) {
          doc.text(v.systolic != null && v.diastolic != null ? `${v.systolic}/${v.diastolic}` : 'N/A', 60, y);
          doc.text(v.hr != null ? `${v.hr}` : 'N/A', 88, y);
          doc.text(v.spo2 != null ? `${v.spo2}%` : 'N/A', 110, y);
          doc.text(bpStatus, 128, y);
        }
        if (includeTemperature) {
          doc.text(v.temperature != null ? `${v.temperature} °${v.temperature_unit || 'C'}` : 'N/A', includeVitals ? 150 : 80, y);
        }
        doc.text(noteLines, notesX, y);
        y += 7;
      });
    }

    y += 8;
    }

    // ─── Section 2: 30-day glucose (grouped by context) ───────────────────────

    if (pdfIncludes.glucose) {
      const glucoseGroupCols = [
      { name: "Date & Time", x: 16 }, { name: "Glucose Level", x: 70 },
      { name: "Guidelines Status", x: 110 }, { name: "Diet Notes", x: 155 }
    ];

    const glucoseGroups = [
      { key: 'fasting' as const, label: 'Fasting' },
      { key: 'pre-meal' as const, label: 'Pre-Meal' },
      { key: 'post-meal' as const, label: 'Post-Meal' },
    ];

    const calcGlucoseAvg = (logs: GlucoseRecord[]) =>
      logs.length ? Math.round(logs.reduce((a, b) => a + Number(b.value), 0) / logs.length) : 0;

    const glFastingPeriod = glucoseFiltered.filter(g => g.context === 'fasting');
    const glPreMealPeriod = glucoseFiltered.filter(g => g.context === 'pre-meal');
    const glPostMealPeriod = glucoseFiltered.filter(g => g.context === 'post-meal');
    const avgFastPeriod = calcGlucoseAvg(glFastingPeriod);
    const avgPreMealPeriod = calcGlucoseAvg(glPreMealPeriod);
    const avgPostMealPeriod = calcGlucoseAvg(glPostMealPeriod);

    drawSummaryBox(`GLUCOSE SUMMARY — ${periodLabel} (${glucoseFiltered.length} readings)`, [
      `Fasting:    ${glFastingPeriod.length ? `avg ${avgFastPeriod} mg/dL (${glFastingPeriod.length} readings)` : 'N/A'}`,
      `Pre-Meal:   ${glPreMealPeriod.length ? `avg ${avgPreMealPeriod} mg/dL (${glPreMealPeriod.length} readings)` : 'N/A'}`,
      `Post-Meal:  ${glPostMealPeriod.length ? `avg ${avgPostMealPeriod} mg/dL (${glPostMealPeriod.length} readings)` : 'N/A'}`,
    ]);

    const drawGlucoseGroupHeader = () => {
      doc.setFillColor(...PDF_THEME.brand);
      doc.rect(14, y, 182, 7, 'F');
      doc.setFillColor(...PDF_THEME.accent);
      doc.rect(14, y + 6, 182, 1, 'F');
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...PDF_THEME.white);
      glucoseGroupCols.forEach(c => doc.text(c.name, c.x, y + 5));
      y += 12;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...PDF_THEME.text);
    };

    const drawGlucoseGroupContinuation = (groupLabel: string) => {
      doc.addPage();
      y = 20;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(...PDF_THEME.brand);
      doc.text(`2. BLOOD GLUCOSE (LAST 30 DAYS) — ${groupLabel} (Cont.)`, 14, y);
      y += 10;
      drawGlucoseGroupHeader();
    };

    // ── Glucose charts (Fasting, Pre-Meal, Post-Meal — three separate charts) ────────
    if (isPremium && glucoseFiltered.length > 1) {
      const glucoseChronological = [...glucoseFiltered].reverse();
      const glucoseChartOpts = (yLabel: string) => ({
        animation: false as const,
        responsive: false,
        plugins: { legend: { position: 'top' as const, labels: { color: PDF_THEME.chartText, font: { size: 13 } } } },
        scales: {
          x: { grid: { color: PDF_THEME.chartGrid }, ticks: { color: PDF_THEME.chartText, autoSkip: true, maxTicksLimit: 8, minRotation: 0, maxRotation: 0, font: { size: 10 } } },
          y: { grid: { color: PDF_THEME.chartGrid }, ticks: { color: PDF_THEME.chartText, font: { size: 10 } }, title: { display: true, text: yLabel, color: PDF_THEME.chartText, font: { size: 11 } } }
        }
      });

      const glucoseContexts: Array<{ key: GlucoseRecord['context']; label: string; color: string }> = [
        { key: 'fasting',   label: 'Fasting Glucose',   color: 'rgb(0, 156, 246)' },
        { key: 'pre-meal',  label: 'Pre-Meal Glucose',  color: 'rgb(0, 134, 154)' },
        { key: 'post-meal', label: 'Post-Meal Glucose', color: 'rgb(80, 126, 160)' },
      ];

      for (const ctx of glucoseContexts) {
        // Filter to ONLY this context's records so every point connects with no nulls/gaps
        const ctxRecords = glucoseChronological.filter(g => g.context === ctx.key);
        if (ctxRecords.length === 0) continue;
        const ctxLabels = ctxRecords.map(g =>
          new Date(g.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        );
        const ctxData = ctxRecords.map(g => g.value);
        const ctxPng = await renderChartToPng({
          type: 'line',
          data: {
            labels: ctxLabels,
            datasets: [{
              label: `${ctx.label} (mg/dL)`,
              data: ctxData,
              borderColor: ctx.color,
              backgroundColor: ctx.color.replace('rgb(', 'rgba(').replace(')', ', 0.07)'),
              fill: true,
              tension: 0.3,
              pointRadius: ctxRecords.length > 30 ? 0 : 2,
              borderWidth: 2,
            }]
          },
          options: glucoseChartOpts('mg/dL')
        });
        if (ctxPng) {
          ensurePageSpace(68);
          doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...PDF_THEME.brand);
          doc.text(`${ctx.label} Trend`, 14, y); y += 4;
          doc.addImage(ctxPng, 'PNG', 14, y, 182, 60);
          y += 64;
        }
      }
    }

    ensurePageSpace(20);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...PDF_THEME.brand);
    doc.text(`2. BLOOD GLUCOSE (${periodLabel})`, 14, y);
    y += 10;

    if (glucoseFiltered.length === 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...PDF_THEME.text);
      doc.text("No glucose readings recorded in the selected period.", 16, y);
      y += 10;
    } else {
      glucoseGroups.forEach(({ key, label }, groupIndex) => {
        const groupLogs = glucoseFiltered.filter(g => g.context === key);

        if (groupIndex > 0) y += 4;
        ensurePageSpace(18);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(...PDF_THEME.brand);
        doc.text(`${label} (${groupLogs.length} reading${groupLogs.length === 1 ? '' : 's'})`, 16, y);
        y += 7;

        if (groupLogs.length === 0) {
          doc.setFont("helvetica", "italic");
          doc.setFontSize(8);
          doc.setTextColor(...PDF_THEME.muted);
          doc.text(`No ${label.toLowerCase()} readings in the selected period.`, 16, y);
          y += 8;
          return;
        }

        drawGlucoseGroupHeader();
        groupLogs.forEach(g => {
          if (y + 7 > 280) drawGlucoseGroupContinuation(label);
          doc.setFontSize(8);
          const noteLines = doc.splitTextToSize(g.notes || '', 30).slice(0, 2);
          doc.text(fmtDT(g.timestamp), 16, y);
          doc.text(g.value ? `${g.value} mg/dL` : 'N/A', 70, y);
          doc.text(evaluateGlucose(g.value, g.context).status, 110, y);
          doc.text(noteLines, 155, y);
          y += 7;
        });
      });
    }

    y += 8;
    }

    // ─── Section 3: 30-day weight ────────────────────────────────────────────

    if (pdfIncludes.weight) {
      const weightCols = [
      { name: "Date & Time", x: 16 }, { name: "Weight (kg)", x: 80 }, { name: "Notes", x: 130 }
    ];

    const latestWeightPeriod = weightsFiltered[0]?.value;
    const oldestWeightPeriod = weightsFiltered.length > 0 ? weightsFiltered[weightsFiltered.length - 1].value : null;
    const weightChangePeriod = latestWeightPeriod != null && oldestWeightPeriod != null && weightsFiltered.length > 1
      ? `${(latestWeightPeriod - oldestWeightPeriod).toFixed(1)} kg`
      : 'N/A';

    drawSummaryBox(`WEIGHT SUMMARY — ${periodLabel} (${weightsFiltered.length} readings)`, [
      `Latest Weight:   ${latestWeightPeriod != null ? `${latestWeightPeriod} kg` : 'N/A'}`,
      `Period Change:   ${weightChangePeriod}`,
    ]);

    // ── Weight chart ─────────────────────────────────────────────────────────
    if (isPremium && weightsFiltered.length > 1) {
      const weightChronological = [...weightsFiltered].reverse();
      const weightLabels = weightChronological.map(w =>
        new Date(w.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      );
      const weightChartPng = await renderChartToPng({
        type: 'line',
        data: {
          labels: weightLabels,
          datasets: [
            { label: 'Weight (kg)', data: weightChronological.map(w => w.value), borderColor: 'rgb(88, 160, 110)', backgroundColor: 'rgba(88, 160, 110, 0.08)', fill: true, tension: 0.3, pointRadius: weightChronological.length > 30 ? 0 : 2, borderWidth: 2 },
          ]
        },
        options: {
          animation: false,
          responsive: false,
          plugins: { legend: { position: 'top', labels: { color: PDF_THEME.chartText, font: { size: 14 } } } },
          scales: {
            x: { grid: { color: PDF_THEME.chartGrid }, ticks: { color: PDF_THEME.chartText, autoSkip: true, maxTicksLimit: 8, minRotation: 0, maxRotation: 0, font: { size: 11 } } },
            y: { grid: { color: PDF_THEME.chartGrid }, ticks: { color: PDF_THEME.chartText, font: { size: 11 } }, title: { display: true, text: 'kg', color: PDF_THEME.chartText, font: { size: 12 } } }
          }
        }
      });
      if (weightChartPng) {
        ensurePageSpace(68);
        doc.addImage(weightChartPng, 'PNG', 14, y, 182, 64);
        y += 68;
      }
    }

    drawHeader(`3. WEIGHT TRACKER (${periodLabel})`, weightCols);

    if (weightsFiltered.length === 0) {
      doc.text(`No weight readings recorded in the selected period.`, 16, y); y += 10;
    } else {
      weightsFiltered.forEach(w => {
        if (y + 7 > 280) drawContinuationHeader("3. WEIGHT TRACKER (Cont.)", weightCols);
        doc.setFontSize(8);
        const noteLines = doc.splitTextToSize(w.notes || '', 40).slice(0, 2);
        doc.text(fmtDT(w.timestamp), 16, y);
        doc.text(w.value ? `${w.value} kg` : 'N/A', 80, y);
        doc.text(noteLines, 130, y);
        y += 7;
      });
    }

    y += 8;
    }

    // ─── Section 4: Medical reports ──────────────────────────────────────────

    if (pdfIncludes.reports) {
      const drawLabReportsSectionHeader = () => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(...PDF_THEME.brand);
      doc.text("4. MEDICAL LAB REPORTS", 14, y);

      y += 8;
    };

    const drawReportRecord = (r: ReportRecord) => {
      const reportType = getReportTypeFromRecord(r);

      ensurePageSpace(30);

      doc.setDrawColor(...PDF_THEME.accent);
      doc.setLineWidth(0.3);
      doc.setFillColor(...PDF_THEME.accentLight);
      doc.roundedRect(14, y, 182, 8, 1, 1, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...PDF_THEME.brand);

      const titleText = r.title && r.title !== reportType
        ? `${r.title} (${reportType})`
        : reportType;

      doc.text(
        `${titleText}  —  ${fmtDT(r.timestamp)}`,
        16,
        y + 5.5
      );

      y += 12;

      const params = parseAllReportParameters(r.data || "");
      const paramKeys = Object.keys(params);

      // Find the previous report of the same type in user's report history
      const typeReports = reports
        .filter(
          report => getReportTypeFromRecord(report) === reportType
        )
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() -
            new Date(a.timestamp).getTime()
        );

      const currentReportIdx = typeReports.findIndex(
        report => report.id === r.id
      );

      const prevReport =
        currentReportIdx !== -1 &&
        currentReportIdx + 1 < typeReports.length
          ? typeReports[currentReportIdx + 1]
          : null;

      const prevParams = prevReport
        ? parseAllReportParameters(prevReport.data || "")
        : {};

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...PDF_THEME.brand);
      doc.text("Lab Results", 16, y);

      y += 5;

      if (paramKeys.length > 0) {
        const headerHeight = 7;

        // ─── Column positions ───────────────────────────────────────────────
        // Order:
        // Parameter | Value | Previous Value | Normal Range

        const parameterX = 18;
        const valueX = 78;
        const previousValueX = 112;
        const normalRangeX = 150;

        // ─── Column widths ──────────────────────────────────────────────────

        const parameterWidth = 55;
        const valueWidth = 30;
        const previousValueWidth = 35;
        const normalRangeWidth = 42;

        // ─── Table header ───────────────────────────────────────────────────

        doc.setFillColor(...PDF_THEME.brand);
        doc.rect(16, y, 176, headerHeight, "F");
        doc.setFillColor(...PDF_THEME.accent);
        doc.rect(16, y + headerHeight - 1, 176, 1, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.setTextColor(...PDF_THEME.white);

        doc.text(
          "Parameter",
          parameterX,
          y + headerHeight / 2 + 1
        );

        doc.text(
          "Value",
          valueX,
          y + headerHeight / 2 + 1
        );

        doc.text(
          "Previous Value",
          previousValueX,
          y + headerHeight / 2 + 1
        );

        doc.text(
          "Normal Range",
          normalRangeX,
          y + headerHeight / 2 + 1
        );

        y += headerHeight;

        // ─── Table rows ─────────────────────────────────────────────────────

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(...PDF_THEME.text);

        paramKeys.forEach((key, paramIndex) => {
          // Parameter
          const keyLines = doc.splitTextToSize(
            key,
            parameterWidth
          );

          // Current value
          const valueLines = doc.splitTextToSize(
            String(params[key]),
            valueWidth
          );

          // Previous value
          const prevVal =
            prevParams[key] !== undefined
              ? String(prevParams[key])
              : "--";

          const prevLines = doc.splitTextToSize(
            prevVal,
            previousValueWidth
          );

          // Normal range
          const range = getNormalRange(key);

          const normalRange = Array.isArray(range)
            ? `${range[0]}–${range[1]}`
            : range ?? "--";

          const normalRangeLines = doc.splitTextToSize(
            String(normalRange),
            normalRangeWidth
          );

          // Determine row height based on the tallest cell
          const lineCount = Math.max(
            keyLines.length,
            valueLines.length,
            prevLines.length,
            normalRangeLines.length
          );

          const rowHeight = Math.max(
            7,
            lineCount * 4.5 + 2
          );

          ensurePageSpace(rowHeight);

          // Alternating row background
          if (paramIndex % 2 === 0) {
            doc.setFillColor(...PDF_THEME.surface);
            doc.rect(
              16,
              y,
              176,
              rowHeight,
              "F"
            );
          }

          // Parameter
          keyLines.forEach(
            (line: string, i: number) => {
              doc.text(
                line,
                parameterX,
                y + 5 + i * 4.5
              );
            }
          );

          // Current value
          valueLines.forEach(
            (line: string, i: number) => {
              doc.text(
                line,
                valueX,
                y + 5 + i * 4.5
              );
            }
          );

          // Previous value
          prevLines.forEach(
            (line: string, i: number) => {
              doc.text(
                line,
                previousValueX,
                y + 5 + i * 4.5
              );
            }
          );

          // Normal range
          normalRangeLines.forEach(
            (line: string, i: number) => {
              doc.text(
                line,
                normalRangeX,
                y + 5 + i * 4.5
              );
            }
          );

          y += rowHeight;
        });
      } else if (r.data?.trim()) {
        // ─── Raw report data ────────────────────────────────────────────────

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(...PDF_THEME.text);

        const resultLines = doc.splitTextToSize(
          r.data.trim(),
          176
        );

        resultLines.forEach((line: string) => {
          ensurePageSpace(5);

          doc.text(line, 16, y);

          y += 4.5;
        });
      } else {
        // ─── No results ─────────────────────────────────────────────────────

        doc.setFont("helvetica", "italic");
        doc.setFontSize(8);
        doc.setTextColor(...PDF_THEME.muted);

        doc.text(
          "No lab results recorded.",
          16,
          y
        );

        y += 5;
      }

      // ─── Notes / Observations ─────────────────────────────────────────────

      if (r.notes?.trim()) {
        y += 2;

        ensurePageSpace(10);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(...PDF_THEME.brand);

        doc.text(
          "Notes / Observations",
          16,
          y
        );

        y += 5;

        doc.setFont("helvetica", "normal");
        doc.setTextColor(...PDF_THEME.text);

        const noteLines = doc.splitTextToSize(
          r.notes.trim(),
          176
        );

        noteLines.forEach((line: string) => {
          ensurePageSpace(5);

          doc.text(line, 16, y);

          y += 4.5;
        });
      }

      y += 6;
    };

    ensurePageSpace(30);

    drawLabReportsSectionHeader();

    if (selectedReportsToExport.length === 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...PDF_THEME.text);

      doc.text(
        "No medical reports selected.",
        16,
        y
      );

      y += 10;
    } else {
      selectedReportsToExport.forEach((r, index) => {
        if (index > 0 && y + 30 > 280) {
          doc.addPage();
          y = 20;

          drawLabReportsSectionHeader();
        }

        drawReportRecord(r);
      });
    }
    }

    // ─── Page numbers ─────────────────────────────────────────────────────────

    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...PDF_THEME.muted);
      doc.text(
        `VitalDiary • Page ${i} of ${pageCount}`,
        145,
        290
        );
    }

    const fromSlug = exportRange.from.toISOString().slice(0, 10);
    const toSlug = exportRange.to.toISOString().slice(0, 10);
    doc.save(`vitaldiary_report_${fromSlug}_to_${toSlug}.pdf`);
    showToast('PDF Report downloaded successfully.', 'success');
  };

  // 4. Download Backup (JSON)
  const handleBackupDownload = async () => {
    if (!isPremium) {
      onOpenUpgrade?.('JSON Database Backup & Restore');
      return;
    }
    let fetchedMedications = [];
    let profile = null;
    try {
      const res = await fetch('/api/medications', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('vital_diary_token')}` }
      });
      if (res.ok) {
        fetchedMedications = await res.json();
      }
      profile = await api.getProfile();
    } catch (err) {
      console.warn("Failed to fetch data for backup", err);
    }

    const backupObj = {
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      user: userEmail,
      vitals,
      glucose,
      weights,
      reports,
      medications: fetchedMedications,
      profile
    };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupObj, null, 2));
    const link = document.createElement("a");
    link.setAttribute("href", dataStr);
    link.setAttribute("download", `vitaldiary_backup_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('JSON Database backup downloaded.', 'success');
  };

  // 5. Trigger Restore upload dialog
  const handleRestoreClick = () => {
    if (!isPremium) {
      onOpenUpgrade?.('JSON Database Backup & Restore');
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const backup = JSON.parse(event.target?.result as string);
        
        if (!backup.vitals && !backup.glucose && !backup.weights && !backup.reports && !backup.medications) {
          showToast('Invalid backup file structure. Missing data arrays.', 'danger');
          return;
        }

        // Call backend bulk restore APIs
        showToast('Restoring database, please wait...', 'info');

        const vitalsRestoreList = Array.isArray(backup.vitals) ? backup.vitals : [];
        const glucoseRestoreList = Array.isArray(backup.glucose) ? backup.glucose : [];
        const weightsRestoreList = Array.isArray(backup.weights) ? backup.weights : [];
        const reportsRestoreList = Array.isArray(backup.reports) ? backup.reports : [];

        // Restore Vitals
        await fetch('/api/vitals/restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('vital_diary_token')}`
          },
          body: JSON.stringify({ logs: vitalsRestoreList })
        });

        // Restore Glucose
        await fetch('/api/glucose/restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('vital_diary_token')}`
          },
          body: JSON.stringify({ logs: glucoseRestoreList })
        });

        // Restore Weights
        await fetch('/api/weight/restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('vital_diary_token')}`
          },
          body: JSON.stringify({ logs: weightsRestoreList })
        });

        // Restore Reports
        await fetch('/api/reports/restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('vital_diary_token')}`
          },
          body: JSON.stringify({ logs: reportsRestoreList })
        });

        // Restore Medications
        const medicationsRestoreList = Array.isArray(backup.medications) ? backup.medications : [];
        await fetch('/api/medications/restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('vital_diary_token')}`
          },
          body: JSON.stringify({ logs: medicationsRestoreList })
        });

        // Restore Profile
        if (backup.profile) {
          try {
            await api.saveProfile(backup.profile);
          } catch (err) {
            console.warn("Failed to restore profile:", err);
          }
        }

        showToast('Database restore complete!', 'success');
        await onRefreshData();
      } catch (err: any) {
        showToast(`Failed to restore backup: ${err.message || 'Invalid JSON format.'}`, 'danger');
      }
    };
    reader.readAsText(file);
    // Reset file input value
    e.target.value = '';
  };

  // 5.5 Import CSV
  const handleCSVImportClick = () => {
    csvInputRef.current?.click();
  };

  const handleCSVImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isPremium) {
      onOpenUpgrade?.('CSV Wearable Import');
      e.target.value = '';
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    showToast('Importing CSV, please wait...', 'info');
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch('/api/vitals/import', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('vital_diary_token')}`
        },
        body: formData
      });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message, 'success');
        await onRefreshData();
      } else {
        showToast(`Import failed: ${data.error}`, 'danger');
      }
    } catch (err: any) {
      showToast(`Import error: ${err.message}`, 'danger');
    }
    e.target.value = '';
  };

  // 6. Delete Account
  const handleAccountDeletion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetConfirm !== 'DELETE MY ACCOUNT') {
      showToast('Verification sentence mismatch.', 'warning');
      return;
    }

    if (!window.confirm("Are you absolutely sure? This will delete your account and all associated data permanently.")) {
      return;
    }

    setDeletingAccount(true);
    try {
      await api.deleteAccount();
      showToast('Account successfully deleted.', 'success');
      onLogout(); // This will clear token and redirect to login
    } catch (err: any) {
      showToast(err.message || 'Failed to delete account.', 'danger');
      setDeletingAccount(false);
    }
  };

  return (
    <section id="settings-view" className="view-section active">
      <div className="dashboard-grid">
        
        {/* Export & backup tools */}
        <div className="panel panel-glass">
          <div className="panel-header border-bottom">
            <div className="panel-title-group">
              <Database className="color-primary" size={22} />
              <h3>Data Management & Exports</h3>
            </div>
          </div>
          
          <div className="panel-body py-3">
            <p className="text-secondary text-sm mb-4">
              Export your records to tabular formats for doctor visits or backup a secure copy locally.
            </p>

            {/* ── Export Period Picker ────────────────────────────────────── */}
            <div className="export-period-picker mb-4">
              <div className="d-flex align-center gap-2 mb-3" style={{ color: 'var(--color-primary)' }}>
                <CalendarRange size={17} />
                <span className="text-sm font-semibold">Export Period</span>
              </div>

              <div className="export-preset-tabs">
                {(['7days', '30days', '90days', '1year', 'all', 'custom'] as ExportPreset[]).map(preset => {
                  const labels: Record<ExportPreset, string> = {
                    '7days': '7 Days', '30days': '30 Days', '90days': '90 Days',
                    '1year': '1 Year', 'all': 'All Time', 'custom': 'Custom'
                  };
                  return (
                    <button
                      key={preset}
                      className={`export-preset-btn${exportPreset === preset ? ' active' : ''}`}
                      onClick={() => setExportPreset(preset)}
                      type="button"
                    >
                      {labels[preset]}
                    </button>
                  );
                })}
              </div>

              {exportPreset === 'custom' && (
                <div className="d-flex gap-3 mt-3 export-custom-dates" style={{ flexWrap: 'wrap' }}>
                  <div className="form-group" style={{ flex: 1, minWidth: '140px' }}>
                    <label className="text-xs text-secondary mb-1 block">From</label>
                    <input
                      type="date"
                      className="form-control"
                      value={customFrom}
                      max={customTo}
                      onChange={e => setCustomFrom(e.target.value)}
                    />
                  </div>
                  <div className="form-group" style={{ flex: 1, minWidth: '140px' }}>
                    <label className="text-xs text-secondary mb-1 block">To</label>
                    <input
                      type="date"
                      className="form-control"
                      value={customTo}
                      min={customFrom}
                      max={today}
                      onChange={e => setCustomTo(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {exportPreset !== 'custom' && (
                <div className="export-range-badge mt-2">
                  <span className="text-xs text-muted">{exportRangeLabel}</span>
                </div>
              )}
            </div>
            {/* ────────────────────────────────────────────────────────────── */}

            {/* ── Export Parameter Selection Button & Pop-up Modal ─────────────────── */}
            <div className="mb-4">
              <button
                ref={sectionsTriggerRef}
                type="button"
                className="btn btn-outline justify-between w-100 included-sections-trigger"
                onClick={() => setShowSectionsModal(true)}
                aria-haspopup="dialog"
                aria-expanded={showSectionsModal}
              >
                <span className="d-flex align-center gap-2">
                  <SlidersHorizontal size={17} className="color-primary" />
                  <span>Included Sections</span>
                </span>
                <span className="text-xs text-muted included-sections-summary">
                  {[
                    pdfIncludes.vitals && 'Vitals',
                    pdfIncludes.temperature && 'Temperature',
                    pdfIncludes.glucose && 'Glucose',
                    pdfIncludes.weight && 'Weight',
                    pdfIncludes.reports && `Reports (${selectedReportIds.length})`
                  ].filter(Boolean).join(', ') || 'None selected'}
                </span>
              </button>
            </div>

            {/* ── Pop-up window for selecting sections (portal to body to escape stacking context) ── */}
            {showSectionsModal && createPortal(
              <div
                className="modal-overlay active included-sections-overlay"
                onClick={event => {
                  if (event.target === event.currentTarget) setShowSectionsModal(false);
                }}
                style={{ zIndex: 1200 }}
              >
                <section
                  className="modal-card included-sections-modal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="included-sections-title"
                  aria-describedby="included-sections-description"
                >
                  <div className="modal-header">
                    <div className="d-flex align-center gap-2">
                      <FileText size={20} className="color-primary" />
                      <div>
                        <h3 id="included-sections-title" style={{ margin: 0, fontSize: '1.15rem' }}>Customize your PDF</h3>
                        <p className="text-xs text-secondary mt-1">Choose which health sections to include</p>
                      </div>
                    </div>
                    <button
                      ref={sectionsCloseRef}
                      className="modal-close"
                      type="button"
                      onClick={() => setShowSectionsModal(false)}
                      aria-label="Close included sections"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="included-sections-body">
                    <div className="included-sections-sidebar">
                      <div className="included-sections-overview">
                        <div>
                          <p id="included-sections-description">
                            Vitals, temperature, glucose, and weight counts reflect <strong>{exportRangeLabel}</strong>.
                          </p>
                          <strong>{selectedSectionCount} of 5 sections selected</strong>
                        </div>
                        <div className="included-sections-actions">
                          <button type="button" className="btn btn-text btn-sm" onClick={() => setAllPdfSections(true)}>
                            Select all
                          </button>
                          <button type="button" className="btn btn-text btn-sm" onClick={() => setAllPdfSections(false)}>
                            Clear all
                          </button>
                        </div>
                      </div>

                      <div className="section-choice-grid" role="group" aria-label="Health sections to include">
                      <label
                        className={`section-choice-card${pdfIncludes.vitals ? ' selected' : ''}`}
                      >
                        <input
                          id="include-vitals"
                          type="checkbox"
                          checked={pdfIncludes.vitals}
                          onChange={event => setPdfIncludes(current => ({ ...current, vitals: event.target.checked }))}
                          aria-describedby="include-vitals-description"
                        />
                        <div className="section-choice-content">
                          <div className="section-choice-heading">
                            <Activity size={17} className="color-primary" />
                            <span className="section-choice-title">Vitals</span>
                            <span className="section-choice-count">{exportRecordCounts.vitals} records</span>
                          </div>
                          <div className="section-choice-desc" id="include-vitals-description">Blood pressure, heart rate, and oxygen saturation.</div>
                        </div>
                      </label>

                      <label className={`section-choice-card${pdfIncludes.temperature ? ' selected' : ''}`}>
                        <input
                          id="include-temperature"
                          type="checkbox"
                          checked={pdfIncludes.temperature}
                          onChange={event => setPdfIncludes(current => ({ ...current, temperature: event.target.checked }))}
                          aria-describedby="include-temperature-description"
                        />
                        <div className="section-choice-content">
                          <div className="section-choice-heading">
                            <Thermometer size={17} className="color-primary" />
                            <span className="section-choice-title">Body Temperature</span>
                            <span className="section-choice-count">{exportRecordCounts.temperature} records</span>
                          </div>
                          <div className="section-choice-desc" id="include-temperature-description">Temperature readings, trend, and unit-normalized average.</div>
                        </div>
                      </label>

                      <label
                        className={`section-choice-card${pdfIncludes.glucose ? ' selected' : ''}`}
                      >
                        <input
                          id="include-glucose"
                          type="checkbox"
                          checked={pdfIncludes.glucose}
                          onChange={event => setPdfIncludes(current => ({ ...current, glucose: event.target.checked }))}
                          aria-describedby="include-glucose-description"
                        />
                        <div className="section-choice-content">
                          <div className="section-choice-heading">
                            <Droplet size={17} className="color-primary" />
                            <span className="section-choice-title">Blood Glucose</span>
                            <span className="section-choice-count">{exportRecordCounts.glucose} records</span>
                          </div>
                          <div className="section-choice-desc" id="include-glucose-description">Fasting, pre-meal, and post-meal readings.</div>
                        </div>
                      </label>

                      <label
                        className={`section-choice-card${pdfIncludes.weight ? ' selected' : ''}`}
                      >
                        <input
                          id="include-weight"
                          type="checkbox"
                          checked={pdfIncludes.weight}
                          onChange={event => setPdfIncludes(current => ({ ...current, weight: event.target.checked }))}
                          aria-describedby="include-weight-description"
                        />
                        <div className="section-choice-content">
                          <div className="section-choice-heading">
                            <Weight size={17} className="color-primary" />
                            <span className="section-choice-title">Body Weight</span>
                            <span className="section-choice-count">{exportRecordCounts.weight} records</span>
                          </div>
                          <div className="section-choice-desc" id="include-weight-description">Weight trend and measurements.</div>
                        </div>
                      </label>

                      <label
                        className={`section-choice-card${pdfIncludes.reports ? ' selected' : ''}`}
                      >
                        <input
                          id="include-reports"
                          type="checkbox"
                          checked={pdfIncludes.reports}
                          onChange={event => setPdfIncludes(current => ({ ...current, reports: event.target.checked }))}
                          aria-describedby="include-reports-description"
                        />
                        <div className="section-choice-content">
                          <div className="section-choice-heading">
                            <FileText size={17} className="color-primary" />
                            <span className="section-choice-title">Medical Reports</span>
                            <span className="section-choice-count">{selectedReportIds.length} selected</span>
                          </div>
                          <div className="section-choice-desc" id="include-reports-description">Laboratory profiles such as CBC, LFT, RFT, lipids, and HbA1c.</div>
                        </div>
                      </label>
                    </div>

                    </div>

                    <section className="included-reports-panel" aria-labelledby="included-reports-title">
                      <div className="included-reports-panel-header">
                        <div>
                          <h4 id="included-reports-title">Medical reports</h4>
                          <p>Search, review, and choose the reports for your PDF.</p>
                        </div>
                        <span className="included-reports-selected-count">{selectedReportIds.length} selected</span>
                      </div>

                    {pdfIncludes.reports ? (
                      <div className="export-reports-selector">
                        <div className="export-reports-toolbar">
                          <label className="export-report-search">
                            <Search size={16} aria-hidden="true" />
                            <input
                              type="search"
                              value={reportSearch}
                              onChange={event => setReportSearch(event.target.value)}
                              placeholder="Search reports by name, type, or notes"
                              aria-label="Search medical reports"
                            />
                          </label>
                          {reports.length > 0 && (
                            <div className="export-report-actions">
                              <button
                                type="button"
                                className="export-action-btn"
                                onClick={handleSelectAllReports}
                              >
                                Select All
                              </button>
                              <button
                                type="button"
                                className="export-action-btn"
                                onClick={handleSelectLatestReportsOnly}
                                title="Select only the latest report for each category"
                              >
                                Select Latest Only
                              </button>
                              <button
                                type="button"
                                className="export-action-btn"
                                onClick={handleDeselectAllReports}
                              >
                                Deselect All
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="export-report-results-count" aria-live="polite">
                          Showing {matchingReports.length} of {reports.length} reports | {selectedReportIds.length} selected
                        </div>

                        {reports.length === 0 ? (
                          <div className="text-xs text-muted py-2">
                            No medical reports saved in your account.
                          </div>
                        ) : (() => {
                          /* Group reports by calendar date (newest date first) */
                          const sorted = matchingReports
                            .slice()
                            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

                          const groups: { dateLabel: string; items: typeof sorted }[] = [];
                          sorted.forEach(report => {
                            const dateLabel = new Date(report.timestamp).toLocaleDateString(undefined, {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric'
                            });
                            const last = groups[groups.length - 1];
                            if (last && last.dateLabel === dateLabel) {
                              last.items.push(report);
                            } else {
                              groups.push({ dateLabel, items: [report] });
                            }
                          });

                          if (sorted.length === 0) {
                            return <div className="export-report-empty">No reports match "{reportSearch.trim()}".</div>;
                          }

                          return (
                            <div className="export-reports-list">
                              {groups.map(group => {
                                const groupReportIds = group.items.map(r => r.id);
                                const isDateFullySelected = groupReportIds.length > 0 && groupReportIds.every(id => selectedReportIds.includes(id));
                                const isDatePartiallySelected = !isDateFullySelected && groupReportIds.some(id => selectedReportIds.includes(id));
                                const isDateCollapsed = collapsedReportDates.has(group.dateLabel);

                                return (
                                  <div key={group.dateLabel}>
                                    {/* Date group header */}
                                    <div className="report-date-group-header">
                                      <label className="report-date-selection">
                                        <input
                                          type="checkbox"
                                          checked={isDateFullySelected}
                                          ref={el => {
                                            if (el) {
                                              el.indeterminate = isDatePartiallySelected;
                                            }
                                          }}
                                          onChange={() => handleToggleReportGroup(groupReportIds)}
                                          aria-label={`${isDateFullySelected ? 'Deselect' : 'Select'} all reports for ${group.dateLabel}`}
                                        />
                                        <span>{group.dateLabel}</span>
                                      </label>
                                      <div className="d-flex align-center gap-2">
                                        <span className="report-date-group-count">{group.items.length} report{group.items.length !== 1 ? 's' : ''}</span>
                                        <button
                                          type="button"
                                          className="report-date-toggle"
                                          aria-label={`${isDateCollapsed ? 'Expand' : 'Collapse'} reports for ${group.dateLabel}`}
                                          aria-expanded={!isDateCollapsed}
                                          onClick={() => setCollapsedReportDates(previous => {
                                            const next = new Set(previous);
                                            if (next.has(group.dateLabel)) next.delete(group.dateLabel);
                                            else next.add(group.dateLabel);
                                            return next;
                                          })}
                                        >
                                          <ChevronDown size={15} style={{ transform: isDateCollapsed ? 'rotate(-90deg)' : undefined }} />
                                        </button>
                                      </div>
                                    </div>
                                    {!isDateCollapsed && (() => {
                                      const reportsByType = new Map<string, typeof group.items>();
                                      group.items.forEach(report => {
                                        const reportType = getReportTypeFromRecord(report);
                                        const matchingTypeReports = reportsByType.get(reportType) || [];
                                        matchingTypeReports.push(report);
                                        reportsByType.set(reportType, matchingTypeReports);
                                      });

                                      const renderReportOption = (
                                        report: ReportRecord,
                                        reportTitle: string,
                                        reportType: string,
                                        index?: number
                                      ) => {
                                        const isSelected = selectedReportIds.includes(report.id);
                                        const showType = reportTitle.toLocaleLowerCase() !== reportType.toLocaleLowerCase();
                                        const reportTime = new Date(report.timestamp).toLocaleTimeString(undefined, {
                                          hour: 'numeric',
                                          minute: '2-digit'
                                        });
                                        return (
                                          <label
                                            key={report.id}
                                            className={`export-report-item${isSelected ? ' selected' : ''}${index !== undefined ? ' nested' : ''}`}
                                          >
                                            <input
                                              type="checkbox"
                                              checked={isSelected}
                                              onChange={() => handleToggleReportSelection(report.id)}
                                              aria-label={`Include ${reportTitle}${index !== undefined ? `, report ${index + 1}` : ''}`}
                                            />
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                              <div className="d-flex align-center gap-2">
                                                <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                                  {reportTitle}
                                                </span>
                                                {showType && <span className="report-type-label">{reportType}</span>}
                                              </div>
                                              {index !== undefined && (
                                                <span className="report-option-index">Report {index + 1} | {reportTime}</span>
                                              )}
                                              {report.notes && (
                                                <p className="text-xs text-muted" style={{ margin: '2px 0 0 0' }}>
                                                  {report.notes}
                                                </p>
                                              )}
                                            </div>
                                          </label>
                                        );
                                      };

                                      return Array.from(reportsByType.entries()).map(([reportType, typeReports]) => {
                                        if (typeReports.length === 1) {
                                          const report = typeReports[0];
                                          return renderReportOption(
                                            report,
                                            report.title?.trim() || reportType,
                                            reportType
                                          );
                                        }

                                        const categoryKey = `${group.dateLabel}:${reportType}`;
                                        const typeReportIds = typeReports.map(report => report.id);
                                        const isCategoryFullySelected = typeReportIds.every(id => selectedReportIds.includes(id));
                                        const isCategoryPartiallySelected = !isCategoryFullySelected
                                          && typeReportIds.some(id => selectedReportIds.includes(id));
                                        const isCategoryExpanded = expandedReportCategories.has(categoryKey);

                                        return (
                                          <div key={categoryKey} className="report-category-group">
                                            <div className={`report-category-header${isCategoryFullySelected ? ' selected' : ''}${isCategoryPartiallySelected ? ' partial' : ''}`}>
                                              <label className="report-category-selection">
                                                <input
                                                  type="checkbox"
                                                  checked={isCategoryFullySelected}
                                                  ref={element => {
                                                    if (element) element.indeterminate = isCategoryPartiallySelected;
                                                  }}
                                                  onChange={() => handleToggleReportGroup(typeReportIds)}
                                                  aria-label={`${isCategoryFullySelected ? 'Deselect' : 'Select'} all ${reportType} reports for ${group.dateLabel}`}
                                                />
                                                <span className="report-category-title">{reportType}</span>
                                                <span className="report-category-count">{typeReports.length} reports</span>
                                              </label>
                                              <button
                                                type="button"
                                                className="report-date-toggle"
                                                aria-label={`${isCategoryExpanded ? 'Collapse' : 'Expand'} ${reportType} reports`}
                                                aria-expanded={isCategoryExpanded}
                                                onClick={() => setExpandedReportCategories(previous => {
                                                  const next = new Set(previous);
                                                  if (next.has(categoryKey)) next.delete(categoryKey);
                                                  else next.add(categoryKey);
                                                  return next;
                                                })}
                                              >
                                                <ChevronDown size={15} style={{ transform: isCategoryExpanded ? undefined : 'rotate(-90deg)' }} />
                                              </button>
                                            </div>
                                            {isCategoryExpanded && (
                                              <div className="report-category-options">
                                                {typeReports.map((report, index) => {
                                                  const title = report.title?.trim();
                                                  const optionTitle = title && title.toLocaleLowerCase() !== reportType.toLocaleLowerCase()
                                                    ? title
                                                    : `${reportType} report`;
                                                  return renderReportOption(report, optionTitle, reportType, index);
                                                })}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      });
                                    })()}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <div className="included-reports-disabled">
                        <FileText size={24} aria-hidden="true" />
                        <p>Turn on <strong>Medical Reports</strong> in the sections list to select reports for your PDF.</p>
                      </div>
                    )}
                    </section>
                  </div>

                  <div className="modal-footer included-sections-footer">
                    <span className="text-xs text-secondary">
                      {selectedSectionCount} section{selectedSectionCount === 1 ? '' : 's'} included
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm d-flex align-center gap-1"
                      onClick={() => setShowSectionsModal(false)}
                    >
                      <Check size={15} /> Done
                    </button>
                  </div>
                </section>
              </div>,
              document.body
            )}
            {/* ────────────────────────────────────────────────────────────── */}

            <div className="d-flex flex-column gap-3">
              <button className="btn btn-outline justify-between" onClick={() => void handleExportPDF()}>
                <span className="d-flex align-center gap-2"><FileText size={18} className="color-danger" /> Export Medical PDF Report</span>
                <span className="text-xs text-muted">
                  {pdfIncludes.reports
                    ? `Period summary + ${selectedReportIds.length} selected report${selectedReportIds.length === 1 ? '' : 's'}`
                    : 'Period summary'}
                </span>
              </button>

              <div className="border-top my-2 pt-3">
                <div className="d-flex justify-between align-center mb-3">
                  <h4 className="text-secondary text-sm font-semibold" style={{ margin: 0 }}>Backup & Restore</h4>
                  {!isPremium && <span className="pro-nav-badge" style={{ cursor: 'pointer' }} onClick={() => onOpenUpgrade?.('JSON Backup & Restore')}>PRO</span>}
                </div>
                <div className="d-flex gap-3">
                  <button 
                    className="btn btn-outline w-50 d-flex align-center justify-center gap-2" 
                    onClick={handleBackupDownload}
                  >
                    <Download size={16} /> Backup Database (JSON)
                  </button>
                  <button 
                    className="btn btn-outline w-50 d-flex align-center justify-center gap-2" 
                    onClick={handleRestoreClick}
                  >
                    <Upload size={16} /> Restore Backup (JSON)
                  </button>
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    style={{ display: 'none' }} 
                    accept=".json"
                    onChange={handleFileRestore} 
                  />
                </div>
              </div>

              <div className="border-top my-2 pt-3">
                <div className="d-flex justify-between align-center mb-3">
                  <h4 className="text-secondary text-sm font-semibold" style={{ margin: 0 }}>Wearable Import</h4>
                  {!isPremium && <span className="pro-nav-badge" style={{ cursor: 'pointer' }} onClick={() => onOpenUpgrade?.('CSV Wearable Import')}>PRO</span>}
                </div>
                <button 
                  className="btn btn-outline w-100 justify-center d-flex align-center gap-2" 
                  onClick={() => {
                    if (!isPremium) {
                      onOpenUpgrade?.('CSV Wearable Import');
                      return;
                    }
                    handleCSVImportClick();
                  }}
                >
                  <Upload size={16} /> Import Vitals (CSV)
                </button>
                <input 
                  type="file" 
                  ref={csvInputRef} 
                  style={{ display: 'none' }} 
                  accept=".csv"
                  onChange={handleCSVImport} 
                />
              </div>
            </div>
          </div>
        </div>

        {/* User Account Details & Hard Reset */}
        <div className="panel panel-glass">
          <div className="panel-header border-bottom">
            <div className="panel-title-group">
              <SettingsIcon className="color-rose" size={22} />
              <h3>Account Settings</h3>
            </div>
          </div>
          
          <div className="panel-body py-3">
            {/* Subscription & Plan Status */}
            <div className="membership-card">
              <div className="d-flex justify-between align-center">
                <span className="text-xs text-secondary font-semibold">Current Membership</span>
                <span className={`membership-badge ${isPremium ? 'premium' : 'free'}`}>
                  {isPremium ? 'PREMIUM' : 'FREE'}
                </span>
              </div>
              <div className="d-flex align-center gap-3">
                <div className="premium-star-icon" style={{ padding: '6px' }}>
                  {isPremium ? (
                    <Crown size={18} className="color-primary" />
                  ) : (
                    <Sparkles size={18} className="color-primary" />
                  )}
                </div>
                <div>
                  <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    {isPremium ? 'VitalDiary Premium Plan' : 'VitalDiary Free Plan'}
                  </div>
                  <div className="text-xs text-secondary">
                    {isPremium ? 'All clinical features, exports & AI active' : 'Core tracking (BP, Glucose, Weight)'}
                  </div>
                </div>
              </div>
              {!isPremium && (
                <button 
                  type="button"
                  className="btn btn-primary w-100 d-flex align-center justify-center gap-2"
                  onClick={() => onOpenUpgrade?.('Premium Membership')}
                  style={{ marginTop: '0.25rem' }}
                >
                  <Sparkles size={15} /> Upgrade to Premium <ArrowRight size={15} />
                </button>
              )}
            </div>

            <div className="mb-4">
              <label className="text-secondary text-xs font-semibold block mb-1">Logged In Account</label>
              <div className="font-semibold text-lg">{userEmail}</div>
              <button className="btn btn-outline btn-sm mt-3" onClick={onLogout}>
                <LogOut size={14} style={{ marginRight: '6px' }} /> Sign Out of App
              </button>
            </div>

            <div className="border-top pt-4">
              <div className="d-flex align-center gap-2 color-danger mb-2">
                <AlertOctagon size={18} />
                <h4 className="font-semibold text-sm">Danger Zone</h4>
              </div>
              <p className="text-secondary text-xs mb-3">
                This action will permanently delete your account, including all your profiles, blood pressure logs, glucose records, medical reports, and settings. This cannot be undone.
              </p>
              
              <form onSubmit={handleAccountDeletion}>
                <div className="form-group mb-3">
                  <label htmlFor="reset-confirm-input" className="text-secondary text-xs">
                    Type <strong>DELETE MY ACCOUNT</strong> to verify:
                  </label>
                  <input 
                    type="text" 
                    id="reset-confirm-input" 
                    className="form-control" 
                    placeholder="Type verification sentence..."
                    value={resetConfirm}
                    onChange={(e) => setResetConfirm(e.target.value)}
                    required
                  />
                </div>
                <button 
                  type="submit" 
                  className="btn btn-primary bg-danger w-100 py-2"
                  disabled={resetConfirm !== 'DELETE MY ACCOUNT' || deletingAccount}
                >
                  {deletingAccount ? 'Deleting account...' : 'Delete My Account'}
                </button>
              </form>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
};
