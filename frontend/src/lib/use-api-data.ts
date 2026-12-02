"use client";

import { useEffect, useState } from "react";
import { loadOrDemo } from "./api";
import { setDemoMode } from "./demo-mode";

export type DataState<T> =
  | { phase: "loading" }
  | { phase: "ready"; data: T; demo: boolean };

/**
 * Charge des données depuis l'API, avec repli sur les données fictives.
 * `call` et `fallback` doivent être stables (fonctions de module ou useCallback).
 * Si l'API ne répond pas, le bandeau « mode démo » s'active pour toute l'application.
 */
export function useApiData<T>(call: () => Promise<T>, fallback: () => T) {
  const [state, setState] = useState<DataState<T>>({ phase: "loading" });

  useEffect(() => {
    let active = true;
    loadOrDemo(call, fallback).then((result) => {
      if (!active) return;
      setDemoMode(result.demo);
      setState({ phase: "ready", data: result.data, demo: result.demo });
    });
    return () => {
      active = false;
    };
  }, [call, fallback]);

  return { state };
}
