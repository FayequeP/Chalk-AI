"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const OTP_LENGTH = 6;
const OTP_KEYS = [
  "digit-1",
  "digit-2",
  "digit-3",
  "digit-4",
  "digit-5",
  "digit-6",
] as const;

type OtpInputProps = {
  value: string;
  onChange: (value: string) => void;
  onComplete: (value: string) => void;
  error?: boolean;
  disabled?: boolean;
};

export function OtpInput({
  value,
  onChange,
  onComplete,
  error,
  disabled,
}: OtpInputProps) {
  const [shake, setShake] = useState(false);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (error) {
      setShake(true);
      const t = setTimeout(() => setShake(false), 500);
      return () => clearTimeout(t);
    }
  }, [error]);

  useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  const focusIndex = useCallback((index: number) => {
    const el = inputsRef.current[index];
    if (el) {
      el.focus();
      el.setSelectionRange(0, 1);
    }
  }, []);

  const handleChange = useCallback(
    (index: number, char: string) => {
      if (!/^\d*$/.test(char)) return;
      const digits = value.split("");
      digits[index] = char.slice(-1);
      const newValue = digits.join("");
      onChange(newValue);
      if (char && index < OTP_LENGTH - 1) {
        focusIndex(index + 1);
      }
      if (newValue.length === OTP_LENGTH && /\d{6}/.test(newValue)) {
        onComplete(newValue);
      }
    },
    [value, onChange, onComplete, focusIndex],
  );

  const handleKeyDown = useCallback(
    (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Backspace") {
        e.preventDefault();
        if (value[index]) {
          const digits = value.split("");
          digits[index] = "";
          onChange(digits.join(""));
        } else if (index > 0) {
          focusIndex(index - 1);
        }
      } else if (e.key === "ArrowLeft" && index > 0) {
        focusIndex(index - 1);
      } else if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
        focusIndex(index + 1);
      }
    },
    [value, onChange, focusIndex],
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLInputElement>) => {
      e.preventDefault();
      const pasted = e.clipboardData
        .getData("text")
        .replace(/\D/g, "")
        .slice(0, OTP_LENGTH);
      if (!pasted) return;
      onChange(pasted);
      if (pasted.length === OTP_LENGTH) {
        onComplete(pasted);
      } else {
        focusIndex(pasted.length);
      }
    },
    [onChange, onComplete, focusIndex],
  );

  return (
    <fieldset
      className={cn(
        "flex min-w-0 justify-center gap-2 border-0 p-0",
        shake && "animate-shake",
      )}
      aria-label="OTP input"
    >
      <legend className="sr-only">OTP input</legend>
      {OTP_KEYS.map((key, i) => (
        <input
          key={key}
          ref={(el) => {
            inputsRef.current[i] = el;
          }}
          aria-label={`Digit ${i + 1} of ${OTP_LENGTH}`}
          className={cn(
            "size-12 rounded-xl border-2 bg-card text-center text-xl font-semibold text-foreground transition-colors focus:border-primary focus:outline-none",
            error ? "border-error" : "border-input",
            disabled && "opacity-50 cursor-not-allowed",
          )}
          disabled={disabled}
          inputMode="numeric"
          maxLength={1}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          type="text"
          value={value[i] ?? ""}
        />
      ))}
    </fieldset>
  );
}
