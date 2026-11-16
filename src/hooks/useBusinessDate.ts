import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { businessDateISO } from '@/lib/date';

export function useBusinessDate() {
  const [businessDate, setBusinessDate] = useState(() => businessDateISO());

  useEffect(() => {
    function refreshDate() {
      const next = businessDateISO();

      setBusinessDate((current) =>
        current === next ? current : next
      );
    }

    // Small polling interval means an app left open overnight rolls over
    // automatically without needing a manual refresh.
    const interval = setInterval(refreshDate, 15000);

    const subscription = AppState.addEventListener(
      'change',
      (state) => {
        if (state === 'active') refreshDate();
      }
    );

    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, []);

  return businessDate;
}
