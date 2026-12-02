import React from 'react';
import { useStore } from '../../context/StoreContext';
import { CameraFeedCard } from './CameraFeedCard';
import { Skeleton } from '../common/Skeleton';
import { liveCamerasEnabled, matchLiveCamera, useLiveCameras } from '../../services/liveCameraService';

export const CameraSection: React.FC = () => {
  const { overviewData, isLoading, connection, selectedStoreId } = useStore();
  const liveSnap = useLiveCameras(selectedStoreId);

  if (isLoading || !overviewData) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="aspect-video w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const cameras = overviewData.cameras;
  const liveCount = liveCamerasEnabled ? liveSnap.cameras.filter((c) => c.status === 'live').length : cameras.filter((c) => c.status === 'live').length;
  const simulated = cameras.length > 0 && (liveCamerasEnabled ? liveCount === 0 : cameras.every((c) => c.status === 'demo' || c.streamType === 'placeholder' || c.streamType === 'demo_canvas'));

  return (
    <section className="space-y-3">
      <p className="text-sm text-slate-600">
        {simulated ? 'Simulated feeds - no live camera is connected yet.' : `${liveCount} of ${cameras.length} feeds live`}
      </p>

      {/* All 4 Cameras in a Single Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {cameras.map((feed) => (
          <CameraFeedCard
            key={feed.id}
            feed={feed}
            liveMode={liveCamerasEnabled}
            live={liveCamerasEnabled ? matchLiveCamera(liveSnap.cameras, feed) : undefined}
          />
        ))}
      </div>

    </section>
  );
};
