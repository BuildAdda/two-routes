import { Suspense } from 'react';
import { Loading } from '@tworoutes/ui';
import { ShipmentBuilder } from './ShipmentBuilder';

export default function ShipPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ShipmentBuilder />
    </Suspense>
  );
}
