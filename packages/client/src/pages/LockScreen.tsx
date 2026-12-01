import { useEffect, useState } from "react";
import { BrandMark } from "../components/ui/BrandMark";
import { LockIcon } from "../components/ui/Icons";

interface LockScreenProps {
  /** Called when the PIN is verified successfully. */
  onUnlock: () => void;
  /** Called when the device is wiped (10 failed attempts). */
  onWiped: () => void;
  /** If true, show PIN setup instead of entry. */
  setupMode?: boolean;
  /** Called when PIN setup is complete. */
  onSetupComplete?: () => void;
}

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "back"];

export default function LockScreen({
  onUnlock,
  onWiped,
  setupMode = false,
  onSetupComplete,
}: LockScreenProps) {
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [step, setStep] = useState<"enter" | "confirm">(setupMode ? "enter" : "enter");
  const [error, setError] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [shaking, setShaking] = useState(false);

  const isSetup = setupMode;
  const targetLength = 6;

  useEffect(() => {
    if (pin.length === targetLength && !isSetup) {
      void handleVerify();
    }
    if (pin.length === targetLength && isSetup && step === "enter") {
      setStep("confirm");
      setConfirmPin("");
    }
    if (confirmPin.length === targetLength && isSetup && step === "confirm") {
      void handleSetup();
    }
  }, [pin, confirmPin, isSetup, step]);

  async function handleVerify() {
    const { verifyPin } = await import("../lib/lock");
    const ok = await verifyPin(pin);
    if (ok) {
      onUnlock();
    } else {
      const { getFailedAttempts } = await import("../lib/lock");
      const a = getFailedAttempts();
      setAttempts(a);
      setError(a >= 10 ? "Device wiped for security." : `Wrong PIN. ${10 - a} attempts left.`);
      setShaking(true);
      setTimeout(() => setShaking(false), 500);
      setPin("");
      if (a >= 10) onWiped();
    }
  }

  async function handleSetup() {
    if (pin !== confirmPin) {
      setError("PINs don't match. Try again.");
      setShaking(true);
      setTimeout(() => setShaking(false), 500);
      setPin("");
      setConfirmPin("");
      setStep("enter");
      return;
    }
    const { setupPin } = await import("../lib/lock");
    await setupPin(pin);
    onSetupComplete?.();
  }

  function handleDigit(digit: string) {
    if (digit === "back") {
      if (isSetup && step === "confirm") {
        setConfirmPin((p) => p.slice(0, -1));
      } else {
        setPin((p) => p.slice(0, -1));
      }
      setError("");
      return;
    }
    if (digit === "") return;

    if (isSetup && step === "confirm") {
      if (confirmPin.length < targetLength) setConfirmPin((p) => p + digit);
    } else {
      if (pin.length < targetLength) setPin((p) => p + digit);
    }
    setError("");
  }

  const displayPin = isSetup && step === "confirm" ? confirmPin : pin;
  const title = isSetup
    ? step === "enter"
      ? "Create your PIN"
      : "Confirm your PIN"
    : "Enter your PIN";
  const subtitle = isSetup
    ? step === "enter"
      ? "Choose a 6-digit PIN to protect this device."
      : "Enter the same PIN again."
    : "This device is locked. Enter your 6-digit PIN.";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-xs">
        <div className="mb-6 flex flex-col items-center gap-2.5">
          <BrandMark size={48} variant="full" title={null} />
          <div className="text-center">
            <p className="text-sm font-bold leading-tight text-slate-900">Matru Suraksha</p>
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
              Araria district
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-slate-100 bg-white text-center shadow-xl shadow-slate-900/5">
          <div className="bg-gradient-to-br from-[#095751] via-[#0d7a73] to-[#044c48] px-5 py-5 text-white">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/15 backdrop-blur-md">
              <LockIcon className="h-6 w-6 text-white" />
            </div>
            <h1 className="text-lg font-bold tracking-tight text-white">{title}</h1>
            <p className="mt-1 text-xs leading-relaxed text-emerald-100/90">{subtitle}</p>
          </div>

          <div className="px-5 py-6">
            {/* PIN dots */}
            <div
              className={`flex justify-center gap-3 ${shaking ? "animate-shake" : ""}`}
              aria-label={`${displayPin.length} of ${targetLength} digits entered`}
            >
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <span
                  key={`d${index}`}
                  className={`h-3.5 w-3.5 rounded-full border-2 transition-all ${
                    index < displayPin.length
                      ? "scale-110 border-teal-600 bg-teal-600"
                      : "border-slate-300 bg-transparent"
                  }`}
                />
              ))}
            </div>

            {error && (
              <p className="mt-3 text-xs font-bold text-red-600" role="alert">
                {error}
              </p>
            )}

            {attempts > 0 && attempts < 10 && !isSetup && (
              <p className="mt-1 text-xs text-slate-500">{attempts} of 10 attempts used</p>
            )}

            {/* Number pad */}
            <div className="mt-6 grid grid-cols-3 gap-2.5">
              {DIGITS.map((d) => {
                if (d === "") return <div key="empty" />;
                if (d === "back") {
                  return (
                    <button
                      key="backspace"
                      type="button"
                      onClick={() => handleDigit("back")}
                      className="flex h-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-700 shadow-sm transition-all hover:bg-slate-100 active:scale-95"
                      aria-label="Backspace"
                    >
                      ←
                    </button>
                  );
                }
                return (
                  <button
                    key={`digit-${d}`}
                    type="button"
                    onClick={() => handleDigit(d)}
                    className="flex h-12 items-center justify-center rounded-2xl border border-slate-200 bg-white text-lg font-bold text-slate-900 shadow-sm transition-all hover:border-teal-300 hover:bg-teal-50/50 active:scale-95"
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <p className="mt-4 text-center text-[11px] font-medium text-slate-500">
          {isSetup
            ? "This PIN protects all data on this device. Don't forget it — 10 wrong attempts wipes everything."
            : "Enter your PIN to access the app. 10 wrong attempts wipes all data."}
        </p>
      </div>
    </div>
  );
}
