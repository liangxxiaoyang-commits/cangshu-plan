"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const STORAGE_KEY = "cangshu.privacy-mode";

interface PrivacyContextValue {
  masked: boolean;
  toggle: () => void;
  setMasked: (value: boolean) => void;
}

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [masked, setMaskedState] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === "1") {
        setMaskedState(true);
      }
    } catch {
      // localStorage 不可用时保持默认不脱敏。
    } finally {
      setReady(true);
    }
  }, []);

  const setMasked = useCallback((value: boolean) => {
    setMaskedState(value);
    setReady(true);
    try {
      window.localStorage.setItem(STORAGE_KEY, value ? "1" : "0");
    } catch {
      // 忽略隐私模式持久化失败。
    }
  }, []);

  const toggle = useCallback(() => {
    setReady(true);
    setMaskedState((previous) => {
      const next = !previous;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // 忽略隐私模式持久化失败。
      }
      return next;
    });
  }, []);

  // 首帧（服务端渲染与 hydration 前）默认脱敏，避免刷新时闪露真实金额；
  // 读取 localStorage 后再决定是否展示金额。
  const effectiveMasked = !ready || masked;
  const value = useMemo(
    () => ({ masked: effectiveMasked, toggle, setMasked }),
    [effectiveMasked, toggle, setMasked],
  );

  return (
    <PrivacyContext.Provider value={value}>
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacy(): PrivacyContextValue {
  const context = useContext(PrivacyContext);
  if (!context) {
    throw new Error("usePrivacy 必须在 PrivacyProvider 内使用");
  }
  return context;
}
