"use client";

import { useCopy } from "@/i18n/public-client";
import { useEffect, useRef, useState } from "react";

type LiveCountdownProps = {
  targetDate: string;
  className?: string;
};

type CountdownState =
  | {
      status: "countdown";
      days: number;
      hours: number;
      minutes: number;
      seconds: number;
    }
  | {
      status: "kickoff" | "tbc";
    };

type CountdownUnitProps = {
  value: string;
  label: string;
};

function getCountdownState(targetDate: string): CountdownState {
  const target = new Date(targetDate).getTime();

  if (Number.isNaN(target)) {
    return { status: "tbc" };
  }

  const diff = target - Date.now();

  if (diff <= 0) {
    return { status: "kickoff" };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return { status: "countdown", days, hours, minutes, seconds };
}

function CountdownUnit({ value, label }: CountdownUnitProps) {
  const timeoutRef = useRef<number | null>(null);
  const hasMounted = useRef(false);
  const displayValueRef = useRef(value);
  const [displayValue, setDisplayValue] = useState(value);
  const [previousValue, setPreviousValue] = useState(value);
  const [isFlipping, setIsFlipping] = useState(false);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      displayValueRef.current = value;
      setDisplayValue(value);
      setPreviousValue(value);
      return;
    }

    if (displayValueRef.current === value) {
      return;
    }

    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
    }

    setPreviousValue(displayValueRef.current);
    displayValueRef.current = value;
    setDisplayValue(value);
    setIsFlipping(true);

    timeoutRef.current = window.setTimeout(() => {
      setPreviousValue(value);
      setIsFlipping(false);
      timeoutRef.current = null;
    }, 340);

    return () => {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [value]);

  return (
    <span className="grid w-[clamp(3rem,19vw,3.9rem)] justify-items-center gap-1 sm:w-[3.35rem]">
      <span className="ksw-flip-tile relative h-[clamp(2.75rem,13vw,3.1rem)] w-full overflow-hidden rounded-lg border border-[#d8ad45]/25 bg-[#070e1d] text-[clamp(1.45rem,7vw,1.9rem)] font-black leading-none text-slate-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),inset_0_-10px_20px_rgba(0,0,0,0.42),0_12px_28px_rgba(0,0,0,0.32)] sm:h-14 sm:text-3xl">
        <span className="ksw-flip-half ksw-flip-half-top">
          <span className="ksw-flip-number ksw-flip-number-top">{isFlipping ? previousValue : displayValue}</span>
        </span>
        <span className="ksw-flip-half ksw-flip-half-bottom">
          <span className="ksw-flip-number ksw-flip-number-bottom">{displayValue}</span>
        </span>
        {isFlipping ? (
          <>
            <span className="ksw-flip-panel ksw-flip-panel-top">
              <span className="ksw-flip-number ksw-flip-number-top">{previousValue}</span>
            </span>
            <span className="ksw-flip-panel ksw-flip-panel-bottom">
              <span className="ksw-flip-number ksw-flip-number-bottom">{displayValue}</span>
            </span>
          </>
        ) : null}
        <span className="pointer-events-none absolute inset-x-0 top-1/2 z-30 h-px bg-black/80 shadow-[0_-1px_0_rgba(255,255,255,0.08)]" />
        <span className="pointer-events-none absolute left-2 top-2 size-1 rounded-full bg-white/25" />
        <span className="pointer-events-none absolute right-2 top-2 size-1 rounded-full bg-white/20" />
      </span>
      <span className="text-[8px] font-black uppercase tracking-[0.1em] text-[#f4d58a] min-[380px]:text-[9px] min-[380px]:tracking-[0.14em] sm:text-[10px] sm:tracking-[0.18em]">
        {label}
      </span>
    </span>
  );
}

function padUnit(value: number) {
  return String(value).padStart(2, "0");
}

function StatusCountdown({ label, className }: { label: string; className: string }) {
  return (
    <div className={`${className} inline-flex`}>
      <span className="rounded-lg border border-[#d8ad45]/25 bg-[linear-gradient(180deg,#22324a,#020815)] px-4 py-3 text-2xl font-black text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_10px_24px_rgba(0,0,0,0.28)]">
        {label}
      </span>
    </div>
  );
}

export function LiveCountdown({ targetDate, className = "" }: LiveCountdownProps) {
  const tr = useCopy();
  const [countdown, setCountdown] = useState<CountdownState>({
    status: "countdown",
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  });

  useEffect(() => {
    const updateCountdown = () => {
      setCountdown(getCountdownState(targetDate));
    };

    updateCountdown();
    const intervalId = window.setInterval(updateCountdown, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [targetDate]);

  if (countdown.status === "kickoff") {
    return <StatusCountdown className={className} label={tr("KICKOFF")} />;
  }

  if (countdown.status === "tbc") {
    return <StatusCountdown className={className} label={tr("TBC")} />;
  }

  if (countdown.status !== "countdown") {
    return null;
  }

  return (
    <div className={`${className} grid w-full max-w-full grid-cols-4 justify-items-center gap-1 min-[380px]:gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:justify-start sm:gap-2`}>
      <CountdownUnit label={tr("DAYS")} value={padUnit(countdown.days)} />
      <CountdownUnit label={tr("HOURS")} value={padUnit(countdown.hours)} />
      <CountdownUnit label={tr("MINUTES")} value={padUnit(countdown.minutes)} />
      <CountdownUnit label={tr("SECONDS")} value={padUnit(countdown.seconds)} />
    </div>
  );
}
