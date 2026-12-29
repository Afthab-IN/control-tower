import { useEffect, useState } from 'react';
import { db } from '../data/db';
import type { ActivityEntry } from '../domain/types';
import { useApp } from './store';

/** Most recent log entries, newest first; reloads whenever any tab commits a change. */
export function useLog(limit?: number): ActivityEntry[] | null {
  const { revision } = useApp();
  const [rows, setRows] = useState<ActivityEntry[] | null>(null);
  useEffect(() => {
    let live = true;
    const q = db.log.orderBy('seq').reverse();
    void (limit ? q.limit(limit) : q).toArray().then((r) => {
      if (live) setRows(r);
    });
    return () => {
      live = false;
    };
  }, [revision, limit]);
  return rows;
}

export function useLocalFlag(key: string): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(() => localStorage.getItem(key) === '1');
  return [
    v,
    (next: boolean) => {
      localStorage.setItem(key, next ? '1' : '0');
      setV(next);
    },
  ];
}
