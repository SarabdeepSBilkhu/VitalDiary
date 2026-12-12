import React, { useState, useMemo, useEffect } from 'react';
import { Calculator, LineChart as ChartIcon, FlaskConical, FileText, X, TrendingUp } from 'lucide-react';
import type { VitalsRecord, GlucoseRecord } from '../utils/evaluators';
import { api, type WeightRecord, type ReportRecord, type ProfileRecord } from '../utils/api';
import { evaluateBP, evaluateHR, evaluateSpO2, evaluateTemperature, evaluateGlucose, formatDateLabel, calculateNormalWeightRange } from '../utils/evaluators';
import { Line } from 'react-chartjs-2';
import type { TooltipItem } from 'chart.js';
import {
  parseReportParameters,
  REPORT_TYPE_OPTIONS,
  getReportTypeFromRecord,
  getNormalRange  
} from '../utils/reportUtils';
import type { ReportType } from '../utils/reportUtils';

// Collect all unique parameter names across a list of reports
function collectParameters(reports: ReportRecord[]): string[] {
  const paramSet = new Set<string>();
  for (const r of reports) {
    const parsed = parseReportParameters(r.data);
    Object.keys(parsed).forEach(k => paramSet.add(k));
  }
  return Array.from(paramSet).sort();
}

// Palette for multi-parameter lines
const PARAM_COLORS = [
  'hsl(200, 85%, 55%)',
  'hsl(355, 78%, 56%)',
  'hsl(150, 80%, 40%)',
  'hsl(35, 90%, 55%)',
  'hsl(280, 80%, 60%)',
  'hsl(30, 100%, 50%)',
  'hsl(170, 60%, 45%)',
  'hsl(310, 70%, 55%)',
];

const formatShortDate = (ts: string) => {
  const d = new Date(ts);
  return d.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
};

const hasNumericReading = (value: unknown) =>
  value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));

const formatNumeric = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2));

const toDateInputValue = (d: Date) => d.toISOString().slice(0, 10);

type TimeframeOption = '7readings' | '30readings' | 'all' | 'custom';


/**
 * Returns two invisible datasets that Chart.js will fill between, creating a
 * green normal-range band.
 * `n` is the number of data points (labels length) so the flat lines span the chart.
 */
function makeNormalBand(
  n: number,
  min: number,
  max: number,
  label = '✓ Normal Range'
): any[] {
  const flat = (v: number) => Array(n).fill(v);

  return [
    {
      label,
      data: flat(max),
      borderColor: 'transparent',
      backgroundColor: 'rgba(72, 199, 116, 0.13)',
      borderWidth: 0,
      pointRadius: 0,
      pointHoverRadius: 0,
      fill: '+1',
      tension: 0,
      order: 10,
    },
    {
      label: `Normal: ${min}–${max}`,
      data: flat(min),
      borderColor: 'transparent',
      borderWidth: 0,
      borderDash: [],
      backgroundColor: 'transparent',
      pointRadius: 0,
      pointHoverRadius: 0,
      fill: false,
      tension: 0,
      order: 11,
    },
  ];
}

function makeBPNormalBands(n: number): any[] {
  const flat = (v: number) => Array(n).fill(v);

  return [
    // Systolic: 90–120
    {
      label: '✓ Systolic Normal Range',
      data: flat(120),
      borderColor: 'transparent',
      backgroundColor: 'rgba(72, 199, 116, 0.13)',
      borderWidth: 0,
      pointRadius: 0,
      pointHoverRadius: 0,
      fill: {
        target: {
          value: 90,
        },
      },
      tension: 0,
      order: 20,
    },

    // Systolic lower boundary
    {
      label: 'Systolic: 90–120',
      data: flat(90),
      borderColor: 'transparent',
      borderWidth: 0,
      borderDash: [],
      backgroundColor: 'transparent',
      pointRadius: 0,
      pointHoverRadius: 0,
      fill: false,
      tension: 0,
      order: 21,
    },

    // Diastolic: 60–80
    {
      label: '✓ Diastolic Normal Range',
      data: flat(80),
      borderColor: 'transparent',
      backgroundColor: 'rgba(72, 199, 116, 0.13)',
      borderWidth: 0,
      pointRadius: 0,
      pointHoverRadius: 0,
      fill: {
        target: {
          value: 60,
        },
      },
      tension: 0,
      order: 22,
    },

    // Diastolic lower boundary
    {
      label: 'Diastolic: 60–80',
      data: flat(60),
      borderColor: 'transparent',
      borderWidth: 0,
      borderDash: [],
      backgroundColor: 'transparent',
      pointRadius: 0,
      pointHoverRadius: 0,
      fill: false,
      tension: 0,
      order: 23,
    },
  ];
}
// ─── Component ──────────────────────────────────────────────────────────────

interface AnalyticsProps {
  vitals: VitalsRecord[];
  glucose: GlucoseRecord[];
  weights: WeightRecord[];
  reports: ReportRecord[];
  isPremium?: boolean;
  onOpenUpgrade?: (feature: string) => void;
}

export const Analytics: React.FC<AnalyticsProps> = ({ vitals, glucose, weights, reports, isPremium = false, onOpenUpgrade }) => {
  const [metric, setMetric] = useState<'bp' | 'hr' | 'spo2' | 'temperature' | 'glucose' | 'weight' | 'reports'>('bp');
  const [timeframe, setTimeframe] = useState<TimeframeOption>('30readings');
  const today = toDateInputValue(new Date());
  const thirtyDaysAgo = toDateInputValue(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
  const [customFrom, setCustomFrom] = useState(thirtyDaysAgo);
  const [customTo, setCustomTo] = useState(today);
  const [selectedReportType, setSelectedReportType] = useState<ReportType>('CBC');
  const [selectedParam, setSelectedParam] = useState<string>('');
  const [trendModalParam, setTrendModalParam] = useState<string>('');
  const [userProfile, setUserProfile] = useState<ProfileRecord | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.getProfile().then(p => {
      if (!cancelled) setUserProfile(p);
    }).catch(() => {
      // Ignore profile fetch failure
    });
    return () => { cancelled = true; };
  }, []);

  // 1. Filter logs by metric and readings count / date range
  const filteredLogs = useMemo(() => {
    let sourceLogs: any[];
    if (metric === 'glucose') {
      sourceLogs = glucose.filter(log => hasNumericReading(log.value));
    } else if (metric === 'weight') {
      sourceLogs = weights.filter(log => hasNumericReading(log.value));
    } else if (metric === 'reports') {
      sourceLogs = reports;
    } else if (metric === 'bp') {
      sourceLogs = vitals.filter(log =>
        hasNumericReading(log.systolic) || hasNumericReading(log.diastolic)
      );
    } else if (metric === 'hr') {
      sourceLogs = vitals.filter(log => hasNumericReading(log.hr));
    } else if (metric === 'spo2') {
      sourceLogs = vitals.filter(log => hasNumericReading(log.spo2));
    } else {
      sourceLogs = vitals.filter(log => hasNumericReading(log.temperature));
    }

    // Filter by custom range if selected
    if (timeframe === 'custom') {
      const from = new Date(customFrom);
      from.setHours(0, 0, 0, 0);
      const to = new Date(customTo);
      to.setHours(23, 59, 59, 999);

      const inRange = sourceLogs.filter(log => {
        const t = new Date(log.timestamp).getTime();
        return t >= from.getTime() && t <= to.getTime();
      });

      return inRange.sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );
    }

    // Sort descending by timestamp (most recent first)
    const sortedDesc = [...sourceLogs].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    let sliced = sortedDesc;
    if (timeframe === '7readings' || (timeframe as string) === '7days') {
      sliced = sortedDesc.slice(0, 7);
    } else if (timeframe === '30readings' || (timeframe as string) === '30days') {
      sliced = sortedDesc.slice(0, 30);
    }

    // Return in chronological order (oldest to newest) for chart plotting
    return [...sliced].reverse();
  }, [metric, timeframe, customFrom, customTo, vitals, glucose, weights, reports]);

  // 2. Collect available parameters when in report mode
  const availableParams = useMemo(() => {
    if (metric !== 'reports') return [];
    return collectParameters(filteredLogs as ReportRecord[]);
  }, [metric, filteredLogs]);

  const reportGroups = useMemo(() => {
    const groups: Record<ReportType, ReportRecord[]> = {
      CBC: [],
      LFT: [],
      RFT: [],
      'Lipid Profile': [],
      'Thyroid Profile': [],
      HbA1c: [],
      ABG: [],
      'Urine Report': [],
      'Other Reports': [],
    };

    reports.forEach(report => {
      groups[getReportTypeFromRecord(report)].push(report);
    });

    Object.values(groups).forEach(group => {
      group.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    });

    return groups;
  }, [reports]);

  const activeReportLogs = useMemo(() => reportGroups[selectedReportType], [reportGroups, selectedReportType]);
  const activeReportParams = useMemo(() => collectParameters(activeReportLogs), [activeReportLogs]);

  // Auto-select first param when params change
  const resolvedParam = useMemo(() => {
    if (metric !== 'reports') return '';
    if (availableParams.includes(selectedParam)) return selectedParam;
    return availableParams[0] ?? '';
  }, [metric, availableParams, selectedParam]);

  const activeReportComparisonRows = useMemo(() => {
    const rows: { parameter: string; latest: number | null; previous: number | null; normalRange: string | null }[] = [];
    activeReportParams.forEach(parameter => {
      const values: number[] = [];
      activeReportLogs.forEach(report => {
        const parsed = parseReportParameters(report.data);
        Object.entries(parsed).forEach(([key, value]) => {
          if (key.toLowerCase() === parameter.toLowerCase()) values.push(value);
        });
      });
      const latest = values[0] ?? null;
      const previous = values[1] ?? null;
      const range = getNormalRange(parameter);
      const normalRange = range ? `${range[0]}–${range[1]}` : null;
      rows.push({ parameter, latest, previous, normalRange });
    });
    return rows;
  }, [activeReportParams, activeReportLogs]);

  const abnormalFindings = useMemo(() => {
    return activeReportComparisonRows
      .filter((row) => {
        if (row.latest === null) return false;

        const range = getNormalRange(row.parameter);
        if (!range) return false;

        return (
          row.latest < range[0] ||
          row.latest > range[1]
        );
      })
      .map((row) => {
        const value = row.latest as number;
        const range = getNormalRange(row.parameter)!;

        return {
          parameter: row.parameter,
          value,
          status: value < range[0] ? 'Low' : 'High',
        };
      });
  }, [activeReportComparisonRows]);

  // 3. Calculate Stats based on filtered logs
  const stats = useMemo(() => {
    const results = {
      avg: '--',
      highest: '--',
      lowest: '--',
      normal: 0,
      warning: 0,
      critical: 0,
      glucoseFastingAvg: '--',
      glucosePreAvg: '--',
      glucosePostAvg: '--',
      estimatedHbA1c: '--',
    };

    if (filteredLogs.length === 0) return results;

    let normalCount = 0;
    let warningCount = 0;
    let criticalCount = 0;

    if (metric === 'bp') {
      const allBpLogs = filteredLogs as VitalsRecord[];
      const bpLogs = allBpLogs.filter(l => l.systolic != null && l.diastolic != null && !isNaN(Number(l.systolic)) && !isNaN(Number(l.diastolic)));
      results.avg = bpLogs.length > 0
        ? `${Math.round(bpLogs.reduce((a, b) => a + Number(b.systolic), 0) / bpLogs.length)}/${Math.round(bpLogs.reduce((a, b) => a + Number(b.diastolic), 0) / bpLogs.length)} mmHg`
        : '--/-- mmHg';
      if (bpLogs.length > 0) {
        const sortedSys = [...bpLogs].sort((a, b) => Number(b.systolic) - Number(a.systolic));
        const sortedDia = [...bpLogs].sort((a, b) => Number(a.diastolic) - Number(b.diastolic));
        results.highest = `${sortedSys[0].systolic}/${sortedSys[0].diastolic}`;
        results.lowest = `${sortedDia[0].systolic}/${sortedDia[0].diastolic}`;
        bpLogs.forEach(log => {
          const e = evaluateBP(Number(log.systolic), Number(log.diastolic));
          if (e.className === 'status-normal') normalCount++;
          else if (e.className === 'status-elevated') warningCount++;
          else criticalCount++;
        });
      }

    } else if (metric === 'hr') {
      const allHrLogs = filteredLogs as VitalsRecord[];
      const hrLogs = allHrLogs.filter(l => l.hr !== null && l.hr !== undefined && !isNaN(Number(l.hr)));
      results.avg = hrLogs.length > 0
        ? `${Math.round(hrLogs.reduce((a, b) => a + Number(b.hr), 0) / hrLogs.length)} bpm`
        : '-- bpm';
      if (hrLogs.length > 0) {
        const sorted = [...hrLogs].sort((a, b) => Number(b.hr) - Number(a.hr));
        results.highest = `${sorted[0].hr} bpm`;
        results.lowest = `${sorted[sorted.length - 1].hr} bpm`;
        hrLogs.forEach(log => {
          const e = evaluateHR(Number(log.hr));
          if (e.className === 'status-normal') normalCount++;
          else if (e.className === 'status-elevated' || e.className === 'status-low') warningCount++;
          else criticalCount++;
        });
      }

    } else if (metric === 'spo2') {
      const spo2Logs = (filteredLogs as VitalsRecord[]).filter(l => l.spo2 !== null && l.spo2 !== undefined);
      if (spo2Logs.length > 0) {
        results.avg = `${Math.round(spo2Logs.reduce((a, b) => a + Number(b.spo2 || 0), 0) / spo2Logs.length)}%`;
        const sorted = [...spo2Logs].sort((a, b) => Number(b.spo2 || 0) - Number(a.spo2 || 0));
        results.highest = `${sorted[0].spo2}%`;
        results.lowest = `${sorted[sorted.length - 1].spo2}%`;
        spo2Logs.forEach(log => {
          const e = evaluateSpO2(Number(log.spo2));
          if (e.className === 'status-normal') normalCount++;
          else if (e.className === 'status-elevated') warningCount++;
          else criticalCount++;
        });
      }

    } else if (metric === 'temperature') {
      const tempLogs = (filteredLogs as VitalsRecord[]).filter(l => l.temperature !== null && l.temperature !== undefined && !isNaN(Number(l.temperature)));
      if (tempLogs.length > 0) {
        // Normalize to Celsius for stats comparison
        const toC = (l: VitalsRecord) => (l.temperature_unit === 'F' ? (Number(l.temperature) - 32) * (5 / 9) : Number(l.temperature));
        const cValues = tempLogs.map(toC);
        const avgC = cValues.reduce((a, b) => a + b, 0) / cValues.length;
        // Display in preferred unit of latest entry
        const latestUnit = tempLogs[tempLogs.length - 1].temperature_unit || 'C';
        const displayVal = (c: number) => (latestUnit === 'F' ? ((c * 9 / 5) + 32).toFixed(1) : c.toFixed(1));

        results.avg = `${displayVal(avgC)} °${latestUnit}`;
        const maxC = Math.max(...cValues);
        const minC = Math.min(...cValues);
        results.highest = `${displayVal(maxC)} °${latestUnit}`;
        results.lowest = `${displayVal(minC)} °${latestUnit}`;

        tempLogs.forEach(log => {
          const e = evaluateTemperature(Number(log.temperature), log.temperature_unit || 'C');
          if (e.className === 'status-normal') normalCount++;
          else if (e.className === 'status-elevated') warningCount++;
          else criticalCount++;
        });
      }

    } else if (metric === 'glucose') {
      const glLogs = filteredLogs as GlucoseRecord[];

      // Estimate HbA1c based on the most recent glucose readings (up to 90 readings)
      const recentGlucose = [...glucose]
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 90);
      if (recentGlucose.length > 0) {
        const sum = recentGlucose.reduce((a, b) => a + Number(b.value), 0);
        const avg = sum / recentGlucose.length;
        const hba1c = (avg + 46.7) / 28.7;
        results.estimatedHbA1c = `${hba1c.toFixed(1)}%`;
      }

      results.avg = glLogs.length > 0 ? `${Math.round(glLogs.reduce((a, b) => a + Number(b.value), 0) / glLogs.length)} mg/dL` : '-- mg/dL';
      if (glLogs.length > 0) {
        const sorted = [...glLogs].sort((a, b) => Number(b.value) - Number(a.value));
        results.highest = `${sorted[0].value} mg/dL`;
        results.lowest = `${sorted[sorted.length - 1].value} mg/dL`;
      }
      const calcAvg = (arr: GlucoseRecord[]) => arr.length ? `${Math.round(arr.reduce((a, b) => a + Number(b.value), 0) / arr.length)} mg/dL` : '--';
      results.glucoseFastingAvg = calcAvg(glLogs.filter(l => l.context === 'fasting'));
      results.glucosePreAvg = calcAvg(glLogs.filter(l => l.context === 'pre-meal'));
      results.glucosePostAvg = calcAvg(glLogs.filter(l => l.context === 'post-meal'));
      glLogs.forEach(log => {
        const e = evaluateGlucose(Number(log.value), log.context);
        if (e.className === 'status-normal') normalCount++;
        else if (e.className === 'status-elevated') warningCount++;
        else criticalCount++;
      });

    } else if (metric === 'weight') {
      const wtLogs = filteredLogs as WeightRecord[];
      const sum = wtLogs.reduce((a, b) => a + Number(b.value), 0);
      results.avg = wtLogs.length > 0 ? `${(sum / wtLogs.length).toFixed(1)} kg` : '-- kg';
      if (wtLogs.length > 0) {
        const sorted = [...wtLogs].sort((a, b) => Number(b.value) - Number(a.value));
        results.highest = `${sorted[0].value} kg`;
        results.lowest = `${sorted[sorted.length - 1].value} kg`;

        const weightRange = calculateNormalWeightRange(userProfile?.height);
        if (weightRange) {
          const [minW, maxW] = weightRange;
          wtLogs.forEach(log => {
            const v = Number(log.value);
            if (v >= minW && v <= maxW) {
              normalCount++;
            } else if (v > maxW && v <= maxW * 1.2) {
              warningCount++;
            } else {
              criticalCount++;
            }
          });
        } else {
          normalCount = wtLogs.length;
        }
      }

    } else if (metric === 'reports') {
      const repLogs = filteredLogs as ReportRecord[];
      if (resolvedParam) {
        const values: number[] = [];
        repLogs.forEach(r => {
          const parsed = parseReportParameters(r.data);
          if (resolvedParam in parsed) values.push(Number(parsed[resolvedParam]));
        });
        if (values.length > 0) {
          results.avg = `${(values.reduce((a, b) => a + Number(b), 0) / values.length).toFixed(2)}`;
          results.highest = `${Math.max(...values).toFixed(2)}`;
          results.lowest = `${Math.min(...values).toFixed(2)}`;
          normalCount = values.length;
        }
      } else {
        results.avg = `${repLogs.length} reports`;
        normalCount = repLogs.length;
      }
    }

    results.normal = normalCount;
    results.warning = warningCount;
    results.critical = criticalCount;
    return results;
  }, [filteredLogs, metric, resolvedParam, glucose, userProfile]);

  // 4. Prepare Chart Data & Options
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)';
  const textColor = isDark ? '#b2ccd6' : '#546e7a';

  const chartData = useMemo(() => {
    const labels = filteredLogs.map(l => formatDateLabel(l.timestamp));

    if (metric === 'bp') {
      const bpLogs = filteredLogs as VitalsRecord[];

      return {
        labels,

        datasets: [
          {
            label: 'Systolic (BP High)',
            data: bpLogs.map(l => l.systolic ?? null),
            spanGaps: true,
            borderColor: 'hsl(355, 78%, 56%)',
            backgroundColor: 'hsla(355, 78%, 56%, 0.10)',
            borderWidth: 3,
            tension: 0.25,
            fill: false,
            pointBackgroundColor: 'hsl(355, 78%, 56%)',
            pointHoverRadius: 7,
            order: 1,
          },

          {
            label: 'Diastolic (BP Low)',
            data: bpLogs.map(l => l.diastolic ?? null),
            spanGaps: true,
            borderColor: 'hsl(200, 85%, 55%)',
            backgroundColor: 'hsla(200, 85%, 55%, 0.10)',
            borderWidth: 3,
            tension: 0.25,
            fill: false,
            pointBackgroundColor: 'hsl(200, 85%, 55%)',
            pointHoverRadius: 7,
            order: 2,
          },

          ...makeBPNormalBands(labels.length),
        ],
      };
    } else if (metric === 'hr') {
      const hrLogs = filteredLogs as VitalsRecord[];

      return {
        labels,
        datasets: [
          {
            label: 'Heart Rate (bpm)',
            data: hrLogs.map(l => (l.hr !== null && l.hr !== undefined ? l.hr : null)),
            borderColor: 'hsl(330, 80%, 60%)',
            backgroundColor: 'transparent',
            borderWidth: 3,
            tension: 0.3,
            fill: false,
            spanGaps: true,
            pointBackgroundColor: 'hsl(330, 80%, 60%)',
            order: 1
          },

          // Normal HR: 60–100 bpm
          ...makeNormalBand(
            labels.length,
            60,
            100
          )
        ]
      };

    } else if (metric === 'spo2') {
      const spo2Logs = filteredLogs as VitalsRecord[];

      return {
        labels,
        datasets: [
          {
            label: 'SpO₂ (%)',
            data: spo2Logs.map(l => l.spo2),
            borderColor: 'hsl(200, 85%, 55%)',
            backgroundColor: 'transparent',
            borderWidth: 3,
            tension: 0.2,
            fill: false,
            pointBackgroundColor: 'hsl(200, 85%, 55%)',
            order: 1
          },

          // Normal SpO₂: 95–100%
          ...makeNormalBand(
            labels.length,
            95,
            100
          )
        ]
      };

    } else if (metric === 'temperature') {
      const tempLogs = filteredLogs as VitalsRecord[];
      // Determine predominant or latest unit for the axis
      const validTempLogs = tempLogs.filter(l => l.temperature !== null && l.temperature !== undefined);
      const targetUnit = validTempLogs.length > 0 && validTempLogs[validTempLogs.length - 1].temperature_unit === 'F' ? 'F' : 'C';

      const data = tempLogs.map(l => {
        if (l.temperature === null || l.temperature === undefined) return null;
        const val = Number(l.temperature);
        if (isNaN(val)) return null;
        const currentUnit = l.temperature_unit || 'C';
        if (currentUnit === targetUnit) return val;
        // Convert
        return targetUnit === 'F' ? Number(((val * 9 / 5) + 32).toFixed(1)) : Number(((val - 32) * (5 / 9)).toFixed(1));
      });

      const normalMin = targetUnit === 'F' ? 97.0 : 36.1;
      const normalMax = targetUnit === 'F' ? 99.0 : 37.2;

      return {
        labels,
        datasets: [
          {
            label: `Temperature (°${targetUnit})`,
            data,
            borderColor: 'hsl(25, 95%, 55%)',
            backgroundColor: 'transparent',
            borderWidth: 3,
            tension: 0.25,
            fill: false,
            spanGaps: true,
            pointBackgroundColor: 'hsl(25, 95%, 55%)',
            order: 1
          },
          ...makeNormalBand(
            labels.length,
            normalMin,
            normalMax
          )
        ]
      };

    } else if (metric === 'weight') {
      const weightLogs = filteredLogs as WeightRecord[];
      const normalWeight = calculateNormalWeightRange(userProfile?.height);

      return {
        labels,
        datasets: [
          {
            label: 'Body Weight (kg)',
            data: weightLogs.map(l => l.value),
            borderColor: 'hsl(150, 80%, 40%)',
            backgroundColor: 'transparent',
            borderWidth: 3,
            tension: 0.2,
            fill: false,
            pointBackgroundColor: 'hsl(150, 80%, 40%)',
            order: 1
          },
          ...(normalWeight
            ? makeNormalBand(
                labels.length,
                normalWeight[0],
                normalWeight[1],
                `Normal Range: ${normalWeight[0]}–${normalWeight[1]} kg`
              )
            : [])
        ]
      };

    } else if (metric === 'reports' && resolvedParam) {
      const repLogs = filteredLogs as ReportRecord[];

      const dataPoints: {
        label: string;
        value: number;
      }[] = [];

      repLogs.forEach(r => {
        const parsed = parseReportParameters(r.data);

        if (resolvedParam in parsed) {
          dataPoints.push({
            label: formatDateLabel(r.timestamp),
            value: parsed[resolvedParam]
          });
        }
      });

      const range = getNormalRange(resolvedParam);

      return {
        labels: dataPoints.map(d => d.label),

        datasets: [
          {
            label: resolvedParam,
            data: dataPoints.map(d => d.value),
            borderColor: PARAM_COLORS[0],
            backgroundColor: 'transparent',
            borderWidth: 3,
            tension: 0.25,
            fill: false,
            pointBackgroundColor: PARAM_COLORS[0],
            pointHoverRadius: 7,
            spanGaps: true,
            order: 1
          },

          // Normal range for medical-report parameter
          ...(range
            ? makeNormalBand(
                dataPoints.length,
                range[0],
                range[1]
              )
            : [])
        ]
      };

    } else {
      return {
        labels: [],
        datasets: []
      };
    }
  }, [filteredLogs, metric, resolvedParam, userProfile]);

  const glucoseCharts = useMemo(() => {
    if (metric !== 'glucose') return null;

    const glLogs = filteredLogs as GlucoseRecord[];

    const buildContextChart = (
      context: string,
      label: string,
      color: string,
      normalMin: number,
      normalMax: number
    ) => {
      const contextLogs = glLogs.filter(
        l => l.context === context
      );

      const chartLabels = contextLogs.map(
        l => formatDateLabel(l.timestamp)
      );

      return {
        logs: contextLogs,

        data: {
          labels: chartLabels,

          datasets: [
            // Actual glucose values
            {
              label,
              data: contextLogs.map(l => l.value),
              borderColor: color,
              backgroundColor: color
                .replace('hsl', 'hsla')
                .replace(')', ', 0.10)'),
              borderWidth: 3,
              tension: 0.3,
              fill: false,
              pointBackgroundColor: color,
              pointHoverRadius: 7,
              order: 1,
            },

            // Green normal range
            ...makeNormalBand(
              chartLabels.length,
              normalMin,
              normalMax
            ),
          ],
        },
      };
    };

    return {
      fasting: buildContextChart(
        'fasting',
        'Fasting Glucose (mg/dL)',
        'hsl(150, 80%, 40%)',
        70,
        99
      ),

      preMeal: buildContextChart(
        'pre-meal',
        'Pre-Meal Glucose (mg/dL)',
        'hsl(35, 90%, 55%)',
        70,
        130
      ),

      postMeal: buildContextChart(
        'post-meal',
        'Post-Meal Glucose (mg/dL)',
        'hsl(280, 80%, 60%)',
        70,
        140
      ),
    };
  }, [filteredLogs, metric]);

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index' as const,
      intersect: false,
    },

    plugins: {
      legend: {
        onClick: (_e: any, legendItem: any, legend: any) => {
          // If clicked item is a normal range band, prevent toggling its visibility
          const text = (legendItem.text || '').toLowerCase();
          if (
            text.includes('normal range') ||
            text.startsWith('normal:') ||
            text.includes('systolic:') ||
            text.includes('diastolic:')
          ) {
            return;
          }
          // Default legend toggle behavior for actual data series
          const index = legendItem.datasetIndex;
          const ci = legend.chart;
          if (ci.isDatasetVisible(index)) {
            ci.hide(index);
            legendItem.hidden = true;
          } else {
            ci.show(index);
            legendItem.hidden = false;
          }
        },
        labels: {
          color: textColor,
          font: { family: 'Outfit' },

          filter: (legendItem: any) => {
            const text = legendItem.text.toLowerCase();

            return (
              !text.includes('normal range') &&
              !text.startsWith('normal:') &&
              !text.includes('systolic:') &&
              !text.includes('diastolic:')
            );
          },
        },
      },

      tooltip: {
        filter: (item: TooltipItem<'line'>) => {
          const text = (item.dataset.label || '').toLowerCase();
          return (
            !text.includes('normal range') &&
            !text.startsWith('normal:') &&
            !text.includes('systolic:') &&
            !text.includes('diastolic:')
          );
        },
        titleFont: { family: 'Outfit' },
        bodyFont: { family: 'Outfit' },
      },
    },

    elements: {
      point: {
        radius: filteredLogs.length > 30 ? 0 : 3,
        hoverRadius: 5,
        hitRadius: 8,
      },
    },

    scales: {
      x: {
        grid: { color: gridColor },
        ticks: {
          color: textColor,
          autoSkip: true,
          maxTicksLimit: 8,
          minRotation: 0,
          maxRotation: 0,
          font: { family: 'Outfit' },
        },
      },

      y: {
        grid: { color: gridColor },
        ticks: {
          color: textColor,
          font: { family: 'Outfit' },
        },
      },
    },
  };


  const titles: Record<typeof metric, string> = {
    bp: 'Blood Pressure Trends',
    hr: 'Heart Rate (BPM) Log',
    spo2: 'Oxygen Saturation (SpO₂) History',
    temperature: 'Body Temperature History',
    glucose: 'Blood Glucose Levels',
    weight: 'Weight Tracker History',
    reports: 'Medical Report Parameter Trends',
  };

  const showSingleChart = metric !== 'glucose' && metric !== 'reports';
  const showGlucoseCharts = metric === 'glucose';
  const showReportCharts = metric === 'reports';

  return (
    <section id="analytics-view" className="view-section active">
      <div className="analytics-controls panel panel-glass mb-4">
        <div className="filters-row">
          <div className="filter-group">
            <label
                htmlFor="analytics-metric-select"
            >
                Select Metric
            </label>
            <select
              id="analytics-metric-select"
              className="form-control"
              style={{ marginBottom: 'var(--space-4)' }}
              value={metric}
              onChange={(e) => {
                const val = e.target.value;
                if (!isPremium && (val === 'hr' || val === 'spo2' || val === 'reports')) {
                  const featureName = val === 'hr' ? 'Heart Rate Analytics' : val === 'spo2' ? 'Blood Oxygen Analytics' : 'Medical Reports Analytics';
                  onOpenUpgrade?.(featureName);
                  return;
                }
                setMetric(val as any);
                setSelectedParam('');
              }}
            >
              <option value="bp">Blood Pressure</option>
              <option value="hr">Heart Rate {!isPremium ? '(PRO)' : ''}</option>
              <option value="spo2">Blood Oxygen (SpO₂) {!isPremium ? '(PRO)' : ''}</option>
              <option value="temperature">Body Temperature</option>
              <option value="glucose">Blood Glucose</option>
              <option value="weight">Body Weight</option>
              <option value="reports">Medical Reports {!isPremium ? '(PRO)' : ''}</option>
            </select>
          </div>

          {metric !== 'reports' && (
            <div className="filter-group">
              <label
                htmlFor="analytics-timeframe-select"
              >
                Range
              </label>

              <select
                id="analytics-timeframe-select"
                className="form-control"
                style={{ marginBottom: 'var(--space-4)' }}
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as any)}
              >
                <option value="7readings">Last 7 Readings</option>
                <option value="30readings">Last 30 Readings</option>
                <option value="all">All Readings</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>
          )}

          {metric !== 'reports' && timeframe === 'custom' && (
            <div className="d-flex gap-3 align-center" style={{ flexWrap: 'wrap' }}>
              <div className="filter-group">
                <label>
                  From
                </label>
                <input
                  type="date"
                  className="form-control"
                  value={customFrom}
                  max={customTo}
                  onChange={(e) => setCustomFrom(e.target.value)}
                />
              </div>
              <div className="filter-group">
                <label>
                  To
                </label>
                <input
                  type="date"
                  className="form-control"
                  value={customTo}
                  min={customFrom}
                  max={today}
                  onChange={(e) => setCustomTo(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className={`dashboard-grid ${showReportCharts ? 'reports-active' : ''}`}>
        {/* Interactive Charts */}
        <div className="panel panel-glass trends-panel">
          <div className="panel-header">
            <div className="panel-title-group">
              {showReportCharts
                ? <FlaskConical className="color-primary" size={22} />
                : <ChartIcon className="color-primary" size={22} />}
              <h3>{titles[metric]}</h3>
            </div>
          </div>

          {showSingleChart && (
            <div className="chart-container-large">
              {chartData.labels.length > 0 ? (
                <Line data={chartData} options={chartOptions} />
              ) : (
                <div className="d-flex align-center justify-center h-100 text-muted">
                  No readings with data for this metric in the selected range.
                </div>
              )}
            </div>
          )}

          {showGlucoseCharts && (
            <div className="glucose-charts-stack">
              {(['fasting', 'preMeal', 'postMeal'] as const).map((ctx, i) => {
                const labels = ['🟢 Fasting', '🟠 Pre-Meal', '🟣 Post-Meal'];
                const colorClasses = ['color-success', 'color-warning', 'color-purple'];
                const emptyMsg = ['No fasting glucose readings recorded.', 'No pre-meal glucose readings recorded.', 'No post-meal glucose readings recorded.'];
                return (
                  <div key={ctx} className="glucose-chart-section">
                    <h4 className={`glucose-chart-label ${colorClasses[i]}`}>{labels[i]}</h4>
                    <div className="chart-container">
                      {glucoseCharts && glucoseCharts[ctx].logs.length > 0 ? (
                        <Line data={glucoseCharts[ctx].data} options={chartOptions} />
                      ) : (
                        <div className="d-flex align-center justify-center h-100 text-muted text-sm">{emptyMsg[i]}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {showReportCharts && (
            <div className="report-charts-stack">
              <div className="panel panel-glass mb-4">
                <div className="panel-header border-bottom">
                  <div className="panel-title-group">
                    <FileText className="color-primary" size={22} />
                    <h3>Select Report Type</h3>
                  </div>
                  <div className="filter-group" style={{ minWidth: '240px' }}>
                    <select
                      className="form-control"
                      value={selectedReportType}
                      onChange={(e) => {
                        setSelectedReportType(e.target.value as ReportType);
                        setSelectedParam('');
                      }}
                    >
                      {REPORT_TYPE_OPTIONS.map(type => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {activeReportLogs.length === 0 ? (
                  <div className="d-flex align-center justify-center h-100 text-muted">
                    No {selectedReportType} reports found.
                  </div>
                ) : (
                  <>
                    <div className="summary-list" style={{ marginTop: 'var(--layout-gap)' }}>
                      <div className="summary-item">
                        <div className="summary-label">Latest Report Date</div>
                        <div className="summary-value">{formatShortDate(activeReportLogs[0].timestamp)}</div>
                      </div>
                    </div>

                    <div className="glucose-chart-section" style={{ marginTop: 'var(--layout-gap)' }}>
                      <h4 className="glucose-chart-label color-danger">
                        Abnormal Findings
                      </h4>
                      <div className="summary-list">
                        {abnormalFindings.length > 0 ? (
                          abnormalFindings.map(item => (
                            <div
                              key={item.parameter}
                              className="summary-item"
                              style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr auto auto',
                                columnGap: '2rem',
                                alignItems: 'center',
                              }}
                            >
                              <div className="summary-label">
                                {item.parameter}
                              </div>

                              <div className="summary-value color-danger">
                                {formatNumeric(item.value)}
                              </div>

                              <div className="summary-value color-gold">
                                {item.status}
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="d-flex align-center justify-center h-100 text-muted">
                            No abnormal findings detected.
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="glucose-chart-section" style={{ marginTop: 'var(--layout-gap)' }}>
                      <h4 className="glucose-chart-label" style={{ color: textColor }}>Parameter Comparison Table</h4>
                      <div className="table-responsive">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>Parameter</th>
                              <th>Latest</th>
                              <th>Previous</th>
                              <th>Normal Range</th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeReportComparisonRows.length > 0 ? activeReportComparisonRows.map(row => (
                              <tr
                                key={row.parameter}
                                onClick={() => setTrendModalParam(row.parameter)}
                                style={{ cursor: 'pointer', transition: 'background 0.15s' }}
                                className="param-trend-row"
                                title={`Click to view trend for ${row.parameter}`}
                              >
                                <td style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <TrendingUp size={13} style={{ opacity: 0.5, flexShrink: 0 }} />
                                  {row.parameter}
                                </td>
                                <td>{row.latest === null ? '--' : formatNumeric(row.latest)}</td>
                                <td>{row.previous === null ? '--' : formatNumeric(row.previous)}</td>
                                <td>{row.normalRange || '--'}</td>
                              </tr>
                            )) : (
                              <tr>
                                <td colSpan={4} className="text-center text-muted py-4">No numeric parameters detected.</td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <p className="text-xs text-muted mt-3" style={{ opacity: 0.65 }}>
                      💡 Click any row in the table above to view its trend chart.
                    </p>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ── Parameter Trend Modal ─────────────────────────────────────────── */}
        {trendModalParam && (() => {
          // Build chart data for the selected modal parameter
          const modalChartLabels = [...activeReportLogs].reverse().map(r => formatShortDate(r.timestamp));
          const modalChartValues = [...activeReportLogs].reverse().map(r => {
            const parsed = parseReportParameters(r.data);
            const match = Object.entries(parsed).find(([key]) => key.toLowerCase() === trendModalParam.toLowerCase());
            return match ? match[1] : null;
          });
          const numericValues = modalChartValues.filter((v): v is number => typeof v === 'number');
          const modalNormalRange = getNormalRange(trendModalParam);
          const modalChartData = {
            labels: modalChartLabels,
            datasets: [
              {
                label: trendModalParam,
                data: modalChartValues,
                borderColor: PARAM_COLORS[0],
                backgroundColor: 'transparent',
                borderWidth: 3,
                tension: 0.25,
                fill: false,
                pointBackgroundColor: PARAM_COLORS[0],
                pointHoverRadius: 7,
                spanGaps: true,
                order: 1,
              },
              ...(modalNormalRange ? makeNormalBand(modalChartLabels.length, modalNormalRange[0], modalNormalRange[1]) : []),
            ],
          };
          const currentVal = numericValues[numericValues.length - 1] ?? null;
          const avgVal = numericValues.length ? numericValues.reduce((a, b) => a + b, 0) / numericValues.length : null;
          const maxVal = numericValues.length ? Math.max(...numericValues) : null;
          const minVal = numericValues.length ? Math.min(...numericValues) : null;

          return (
            <div
              className="modal-overlay active"
              onClick={(e) => { if (e.target === e.currentTarget) setTrendModalParam(''); }}
              style={{ zIndex: 1200 }}
            >
              <div
                className="modal-card"
                style={{ maxWidth: '680px', width: '95%', maxHeight: '85vh', overflowY: 'auto' }}
              >
                <div className="modal-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <TrendingUp size={20} style={{ color: PARAM_COLORS[0] }} />
                    <div>
                      <h3 style={{ margin: 0 }}>{trendModalParam}</h3>
                      <p style={{ margin: 0, fontSize: '0.75rem', opacity: 0.6 }}>{selectedReportType} — Parameter Trend</p>
                    </div>
                  </div>
                  <button
                    className="modal-close"
                    onClick={() => setTrendModalParam('')}
                    aria-label="Close trend"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="modal-body">
                  {/* Mini stat row */}
                  <div className="summary-list" style={{ marginBottom: 'var(--layout-gap)' }}>
                    <div className="summary-item">
                      <div className="summary-label">Current</div>
                      <div className="summary-value">{currentVal !== null ? formatNumeric(currentVal) : '--'}</div>
                    </div>
                    <div className="summary-item">
                      <div className="summary-label">Average</div>
                      <div className="summary-value">{avgVal !== null ? formatNumeric(avgVal) : '--'}</div>
                    </div>
                    <div className="summary-item">
                      <div className="summary-label">Highest</div>
                      <div className="summary-value">{maxVal !== null ? formatNumeric(maxVal) : '--'}</div>
                    </div>
                    <div className="summary-item">
                      <div className="summary-label">Lowest</div>
                      <div className="summary-value">{minVal !== null ? formatNumeric(minVal) : '--'}</div>
                    </div>
                    <div className="summary-item">
                      <div className="summary-label">Data Points</div>
                      <div className="summary-value">{numericValues.length}</div>
                    </div>
                  </div>

                  {/* Trend chart */}
                  {numericValues.length > 0 ? (
                    <div style={{ height: '280px' }}>
                      <Line data={modalChartData} options={{
                        ...chartOptions,
                        maintainAspectRatio: false,
                        plugins: {
                          ...chartOptions.plugins,
                          legend: { display: false },
                        },
                      }} />
                    </div>
                  ) : (
                    <div className="d-flex align-center justify-center text-muted" style={{ height: '120px' }}>
                      Not enough data points to plot a trend.
                    </div>
                  )}

                  {/* Navigation hint */}
                  {activeReportParams.length > 1 && (
                    <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--layout-gap)', flexWrap: 'wrap' }}>
                      {activeReportParams.map(p => (
                        <button
                          key={p}
                          onClick={() => setTrendModalParam(p)}
                          style={{
                            padding: '4px 12px',
                            borderRadius: '999px',
                            border: '1px solid',
                            fontSize: '0.75rem',
                            cursor: 'pointer',
                            background: p === trendModalParam ? PARAM_COLORS[0] : 'transparent',
                            borderColor: p === trendModalParam ? PARAM_COLORS[0] : 'var(--border)',
                            color: p === trendModalParam ? '#fff' : 'var(--text-secondary)',
                            transition: 'all 0.15s',
                          }}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Statistics Panel */}
        {!showReportCharts && (
          <div className="panel panel-glass summary-panel">
            <div className="panel-header">
              <div className="panel-title-group">
                <Calculator className="color-rose" size={22} />
                <h3>Reading Statistics</h3>
              </div>
            </div>

            <div className="stats-details">
              <div className="stats-subgroup">
                <h4 className="stats-subgroup-title">Averages</h4>
                <div className="summary-list">
                  <div className="summary-item">
                    <div className="summary-label">
                      {metric === 'glucose' ? 'Overall Average' : 'Average Value'}
                    </div>
                    <div className="summary-value">{stats.avg}</div>
                  </div>

                  {metric === 'glucose' && (
                    <>
                      <div className="summary-item">
                        <div className="summary-label">Estimated HbA1c (90 Readings)</div>
                        <div className="summary-value">{stats.estimatedHbA1c}</div>
                      </div>
                      <div className="summary-item">
                        <div className="summary-label">Fasting Average</div>
                        <div className="summary-value">{stats.glucoseFastingAvg}</div>
                      </div>
                      <div className="summary-item">
                        <div className="summary-label">Pre-Meal Average</div>
                        <div className="summary-value">{stats.glucosePreAvg}</div>
                      </div>
                      <div className="summary-item">
                        <div className="summary-label">Post-Meal Average</div>
                        <div className="summary-value">{stats.glucosePostAvg}</div>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="stats-subgroup mt-3">
                <h4 className="stats-subgroup-title">Extrema Records</h4>
                <div className="summary-list">
                  <div className="summary-item">
                    <div className="summary-label">Highest Record</div>
                    <div className="summary-value color-danger">{stats.highest}</div>
                  </div>
                  <div className="summary-item">
                    <div className="summary-label">Lowest Record</div>
                    <div className="summary-value color-success">{stats.lowest}</div>
                  </div>
                </div>
              </div>

              <div className="stats-subgroup mt-3">
                <h4 className="stats-subgroup-title">
                  Health Distribution
                </h4>
                <div className="summary-list">
                    <div className="summary-item">
                      <div className="summary-label">Normal Readings</div>
                      <div className="summary-value color-success">{stats.normal}</div>
                    </div>
                    <div className="summary-item">
                      <div className="summary-label">Elevated/Warning</div>
                      <div className="summary-value color-warning">{stats.warning}</div>
                    </div>
                    <div className="summary-item">
                      <div className="summary-label">High / Critical</div>
                      <div className="summary-value color-danger">{stats.critical}</div>
                    </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
