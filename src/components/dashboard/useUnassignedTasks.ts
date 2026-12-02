import { useCallback, useEffect, useState } from 'react';
import { apiGet, isAbort } from '../../services/api/client';
import { IS_DEMO_MODE } from '../../services/api/config';
import { useLiveRefresh } from '../../services/api/realtime';

export interface UnassignedTask {
  id: string;
  title: string;
  priority: string;
  shelfId: string | null;
}

interface TaskDto { id: string; title: string; status: string; priority: string; assignedEmployeeId: string | null; shelfId: string | null }

const TASK_LIMIT = 100;

/** Open tasks nobody has been assigned yet. */
export function useUnassignedTasks(storeId: string): UnassignedTask[] {
  const [tasks, setTasks] = useState<UnassignedTask[]>([]);
  const load = useCallback(async () => {
    if (IS_DEMO_MODE) return;
    try {
      const res = await apiGet<{ items: TaskDto[] }>(`/api/stores/${encodeURIComponent(storeId)}/tasks`, { limit: TASK_LIMIT });
      setTasks(res.items.filter((t) => !t.assignedEmployeeId && t.status === 'new').map((t) => ({ id: t.id, title: t.title, priority: t.priority, shelfId: t.shelfId ?? null })));
    } catch (err) {
      if (!isAbort(err)) setTasks([]);
    }
  }, [storeId]);
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(['task.'], () => void load());
  return tasks;
}
