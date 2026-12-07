// PlanContext: shares ONE workload plan between the Plan, Forecast and History screens.
// React Context is the built-in way to share state without Redux.
// Phase 6: the plan, mode and calibration are also saved on the phone and restored at startup.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { buildDemoPlan } from '../constants/demoScenario';
import { readTelemetry } from '../services/batteryService';
import { DEFAULT_CALIBRATION } from '../services/calibrationService';
import { createEmptyPlan } from '../services/planService';
import { loadCalibration, loadPlanState, saveCalibration, savePlanState } from '../services/storageService';
import type { CalibrationState, WorkloadPlan } from '../types';

export type PlanMode = 'live' | 'demo';

// Where the starting battery value came from (shown with a tag in the UI).
export type StartBatterySource = 'live' | 'simulated' | 'fallback';

const FALLBACK_START_PERCENT = 50; // used only if the phone cannot report battery

type PlanContextValue = {
  plan: WorkloadPlan;
  mode: PlanMode;
  startSource: StartBatterySource;
  calibration: CalibrationState;
  updatePlan: (updater: (previous: WorkloadPlan) => WorkloadPlan) => void;
  switchMode: (mode: PlanMode) => Promise<void>;
  refreshLiveBattery: () => Promise<void>;
  updateCalibration: (state: CalibrationState) => Promise<void>;
};

const PlanContext = createContext<PlanContextValue | null>(null);

export function PlanProvider({ children }: { children: ReactNode }) {
  const [plan, setPlan] = useState<WorkloadPlan>(() => createEmptyPlan(FALLBACK_START_PERCENT, false));
  const [mode, setMode] = useState<PlanMode>('live');
  const [startSource, setStartSource] = useState<StartBatterySource>('fallback');
  const [calibration, setCalibration] = useState<CalibrationState>(DEFAULT_CALIBRATION);
  const [isLoaded, setIsLoaded] = useState(false);
  const calibrationRef = useRef(DEFAULT_CALIBRATION); // latest value, readable inside callbacks

  const updatePlan = useCallback((updater: (previous: WorkloadPlan) => WorkloadPlan) => {
    setPlan((previous) => updater(previous));
  }, []);

  // Live mode: start from the phone's REAL battery level and Low Power Mode state,
  // and use the calibrated model factor.
  const refreshLiveBattery = useCallback(async () => {
    const telemetry = await readTelemetry();
    const hasBattery = telemetry.batteryPercent !== null;
    setStartSource(hasBattery ? 'live' : 'fallback');
    setPlan((previous) => {
      const next = {
        ...previous,
        startBatteryPercent: telemetry.batteryPercent ?? FALLBACK_START_PERCENT,
        lowPowerMode: telemetry.lowPowerMode ?? previous.lowPowerMode,
        calibrationFactor: calibrationRef.current.factor,
      };
      const unchanged =
        next.startBatteryPercent === previous.startBatteryPercent &&
        next.lowPowerMode === previous.lowPowerMode &&
        next.calibrationFactor === previous.calibrationFactor;
      return unchanged ? previous : next; // avoid needless re-forecasts when nothing changed
    });
  }, []);

  const switchMode = useCallback(
    async (nextMode: PlanMode) => {
      setMode(nextMode);
      if (nextMode === 'demo') {
        setPlan(buildDemoPlan()); // fixed, reproducible inputs (calibration factor 1)
        setStartSource('simulated');
      } else {
        await refreshLiveBattery(); // keep the tasks, swap in the real battery level
      }
    },
    [refreshLiveBattery],
  );

  const updateCalibration = useCallback(
    async (state: CalibrationState) => {
      setCalibration(state);
      calibrationRef.current = state;
      await saveCalibration(state);
      // Demo mode stays on default assumptions so it is always reproducible.
      if (mode === 'live') setPlan((previous) => ({ ...previous, calibrationFactor: state.factor }));
    },
    [mode],
  );

  // Startup: restore saved data, then read the real battery if we are in live mode.
  useEffect(() => {
    (async () => {
      const [savedState, savedCalibration] = await Promise.all([loadPlanState(), loadCalibration()]);
      if (savedCalibration) {
        setCalibration(savedCalibration);
        calibrationRef.current = savedCalibration;
      }
      if (savedState) {
        setPlan(savedState.plan);
        setMode(savedState.mode);
      }
      if (savedState?.mode === 'demo') {
        setStartSource('simulated');
      } else {
        await refreshLiveBattery();
      }
      setIsLoaded(true);
    })();
  }, [refreshLiveBattery]);

  // Save the plan whenever it changes (only after the first load, so we never overwrite saved data).
  useEffect(() => {
    if (isLoaded) savePlanState({ plan, mode });
  }, [plan, mode, isLoaded]);

  return (
    <PlanContext.Provider
      value={{ plan, mode, startSource, calibration, updatePlan, switchMode, refreshLiveBattery, updateCalibration }}
    >
      {children}
    </PlanContext.Provider>
  );
}

// Screens call usePlan() to read or change the shared plan.
export function usePlan(): PlanContextValue {
  const value = useContext(PlanContext);
  if (!value) throw new Error('usePlan must be used inside <PlanProvider>');
  return value;
}