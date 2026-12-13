import { Address, Parcel, ProhibitedItem, Shipment, nextSequence } from '@tworoutes/db';
import {
  SHIPMENT_TRANSITIONS,
  checkRestricted,
  combineParcels as combineShared,
  type BoxMeasure as SharedBoxMeasure,
  type QuoteInput,
  type ServiceCode,
  type ShipmentStatus,
  customsSchema,
  shipmentCreateSchema,
} from '@tworoutes/shared';
import type { z } from 'zod';
import { AppError } from '../../lib/http';
import { requireLane } from '../../lib/lanes';
import { notifyUser } from '../../lib/notify';
import { quote } from '../../lib/pricing';

export type ShipmentDocument = InstanceType<typeof Shipment>;

type BoxMeasure = SharedBoxMeasure;

/** Shared estimate (packages/shared) with errors mapped to a 400 for the customer. */
export function combineParcels(parcels: BoxMeasure[]) {
  try {
    return combineShared(parcels);
  } catch (err) {
    throw AppError.badRequest((err as Error).message);
  }
}

async function priceFor(
  input: QuoteInput,
  service: ServiceCode,
): Promise<{ q: Awaited<ReturnType<typeof quote>>; svc: Awaited<ReturnType<typeof quote>>['services'][number] }> {
  const q = await quote(input);
  if (q.quotable === false) throw AppError.badRequest(q.message ?? 'Please contact us for a quote to this country.');
  const svc = q.services.find((s) => s.service === service);
  if (!svc || !svc.available) throw AppError.badRequest(svc?.reason ?? q.warnings[0] ?? 'This service is not available');
  return { q, svc };
}

function applyPrice(shipment: ShipmentDocument, q: Awaited<ReturnType<typeof quote>>, svc: { lines: unknown[]; subtotalINR: number; gstINR: number; totalINR: number; dutyEstimateINR?: number }) {
  shipment.set({
    volumetricKg: q.volumetricKg,
    chargeableKg: q.chargeableKg,
    'price.lines': svc.lines,
    'price.subtotalINR': svc.subtotalINR,
    'price.gstINR': svc.gstINR,
    'price.totalINR': svc.totalINR,
    'price.dutyEstimateINR': svc.dutyEstimateINR,
  });
}

function quoteInputFor(shipment: ShipmentDocument, box: ReturnType<typeof combineParcels>, parcelCount: number): QuoteInput {
  return {
    country: shipment.address?.country ?? '',
    origin: shipment.originCountry ?? undefined,
    postalCode: shipment.address?.postalCode ?? undefined,
    weightKg: box.weightKg,
    lengthCm: box.lengthCm,
    widthCm: box.widthCm,
    heightCm: box.heightCm,
    parcelCount,
    repack: shipment.repack ?? false,
    storageDays: box.storageDays,
    insurance: shipment.insurance ?? false,
    declaredValueINR: shipment.customs?.declaredValueINR ?? undefined,
  };
}

export async function createShipment(userId: string, input: z.infer<typeof shipmentCreateSchema>) {
  const [address, parcels] = await Promise.all([
    Address.findOne({ _id: input.addressId, user: userId }).lean(),
    Parcel.find({ _id: { $in: input.parcelIds }, user: userId, status: 'in_locker', shipment: null }).lean(),
  ]);
  if (!address) throw AppError.badRequest('Please choose a delivery address');
  if (parcels.length !== input.parcelIds.length) throw AppError.badRequest('Some parcels are not available to ship');
  // Lane check: origin must be an active origin (default = first), address country an active destination.
  const lane = await requireLane(address.country, input.originCountry);

  const box = combineParcels(parcels);
  const seq = await nextSequence('shipment', 100000);
  const shipment = new Shipment({
    code: `TRS-${seq}`,
    user: userId,
    parcels: parcels.map((p) => p._id),
    originCountry: lane.origin,
    address: {
      fullName: address.fullName,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2,
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      country: address.country,
    },
    service: input.service,
    insurance: input.insurance,
    repack: input.repack,
    weightKg: box.weightKg,
    lengthCm: box.lengthCm,
    widthCm: box.widthCm,
    heightCm: box.heightCm,
    status: 'draft',
    events: [{ status: 'draft', note: 'Shipment request created' }],
  }) as ShipmentDocument;

  const { q, svc } = await priceFor(quoteInputFor(shipment, box, parcels.length), input.service);
  applyPrice(shipment, q, svc);
  await shipment.save();

  // Reserve parcels; only those still free are updated (guards double booking).
  const reserved = await Parcel.updateMany(
    { _id: { $in: input.parcelIds }, shipment: null, status: 'in_locker' },
    { $set: { shipment: shipment._id } },
  );
  if (reserved.modifiedCount !== parcels.length) {
    await Parcel.updateMany({ shipment: shipment._id }, { $set: { shipment: null } });
    await shipment.deleteOne();
    throw AppError.conflict('A parcel was just used in another shipment. Please try again.');
  }
  return shipment;
}

export async function getOwnShipment(userId: string, id: string): Promise<ShipmentDocument> {
  const shipment = await Shipment.findOne({ _id: id, user: userId });
  if (!shipment) throw AppError.notFound('Shipment');
  return shipment;
}

/** Customs form: blocks prohibited items, then re-prices with the declared value (insurance). */
export async function submitCustoms(shipment: ShipmentDocument, input: z.infer<typeof customsSchema>) {
  if (!['draft', 'awaiting_payment'].includes(shipment.status)) {
    throw AppError.badRequest('Customs can only be changed before payment');
  }
  const country = shipment.address?.country ?? '';
  // The destination may have been switched off since the shipment was created.
  await requireLane(country, shipment.originCountry);
  const list = await ProhibitedItem.find().select('name keywords countries level').lean();
  const text = input.items.map((i) => `${i.description} ${i.category}`).join(' | ');
  const hits = checkRestricted(
    text,
    country,
    list.map((l) => ({ name: l.name, keywords: l.keywords ?? [], countries: l.countries ?? ['*'], level: l.level as 'block' | 'warn' })),
  );
  const blocked = hits.filter((h) => h.level === 'block');
  if (blocked.length > 0) {
    throw AppError.badRequest(`These items cannot be shipped to ${country}: ${blocked.map((b) => b.name).join(', ')}`);
  }

  const declaredValueINR = input.items.reduce((sum, i) => sum + i.quantity * i.valueINR, 0);
  shipment.set('customs', { ...input, declaredValueINR, flagged: hits, submittedAt: new Date() });
  await repriceShipment(shipment);
  if (shipment.status === 'draft') {
    shipment.status = 'awaiting_payment';
    shipment.events.push({ status: 'awaiting_payment', note: 'Customs declaration submitted', at: new Date() });
  }
  await shipment.save();
  return { shipment, warnings: hits.filter((h) => h.level === 'warn') };
}

/** Re-price from parcels (estimate) or from the packed box (final). */
export async function repriceShipment(shipment: ShipmentDocument, packedBox?: BoxMeasure) {
  const parcels = await Parcel.find({ _id: { $in: shipment.parcels } })
    .select('weightKg lengthCm widthCm heightCm receivedAt')
    .lean();
  const estimate = combineParcels(parcels);
  const box = packedBox
    ? {
        ...estimate,
        weightKg: packedBox.weightKg ?? estimate.weightKg,
        lengthCm: packedBox.lengthCm ?? estimate.lengthCm,
        widthCm: packedBox.widthCm ?? estimate.widthCm,
        heightCm: packedBox.heightCm ?? estimate.heightCm,
      }
    : estimate;
  const { q, svc } = await priceFor(quoteInputFor(shipment, box, parcels.length), shipment.service as ServiceCode);
  shipment.set({ weightKg: box.weightKg, lengthCm: box.lengthCm, widthCm: box.widthCm, heightCm: box.heightCm });
  applyPrice(shipment, q, svc);
  return svc.totalINR;
}

const STATUS_TEXT: Partial<Record<ShipmentStatus, string>> = {
  paid: 'Payment received. Our team will pack your parcels soon.',
  packing: 'Your parcels are being packed.',
  ready: 'Your box is packed and ready to ship.',
  shipped: 'Your shipment has left our warehouse.',
  in_transit: 'Your shipment is on its way.',
  out_for_delivery: 'Your shipment is out for delivery.',
  delivered: 'Your shipment has been delivered. Thank you for choosing TwoRoutes!',
  cancelled: 'Your shipment request was cancelled.',
};

/** The only way to change shipment status: checks allowed transitions and notifies the customer. */
export async function transition(
  shipment: ShipmentDocument,
  to: ShipmentStatus,
  opts: { note?: string; carrier?: string; trackingNumber?: string; notify?: boolean } = {},
) {
  const from = shipment.status as ShipmentStatus;
  if (from !== to && !(SHIPMENT_TRANSITIONS[from] ?? []).includes(to)) {
    throw AppError.badRequest(`Cannot move a shipment from "${from}" to "${to}"`);
  }
  const now = new Date();
  shipment.status = to;
  if (opts.carrier) shipment.carrier = opts.carrier;
  if (opts.trackingNumber) shipment.trackingNumber = opts.trackingNumber;
  shipment.events.push({ status: to, note: opts.note ?? STATUS_TEXT[to] ?? '', at: now });

  if (to === 'paid') shipment.paidAt = now;
  if (to === 'packing') await Parcel.updateMany({ shipment: shipment._id }, { $set: { status: 'packing' } });
  if (to === 'shipped') await Parcel.updateMany({ shipment: shipment._id }, { $set: { status: 'shipped' } });
  if (to === 'delivered') shipment.deliveredAt = now;
  if (to === 'delivered' || to === 'cancelled') shipment.set('retention.closedAt', now);
  if (to === 'cancelled') {
    await Parcel.updateMany({ shipment: shipment._id }, { $set: { shipment: null, status: 'in_locker' } });
  }
  await shipment.save();

  if (opts.notify !== false && STATUS_TEXT[to]) {
    const tracking = shipment.trackingNumber ? ` Tracking: ${shipment.carrier ?? ''} ${shipment.trackingNumber}.` : '';
    await notifyUser(String(shipment.user), {
      type: 'shipment_update',
      title: `Shipment ${shipment.code}: ${to.replace(/_/g, ' ')}`,
      body: `${STATUS_TEXT[to]}${tracking}`,
      link: `/account/shipments/${String(shipment._id)}`,
      template: 'shipment.update',
      vars: { code: shipment.code, status: to.replace(/_/g, ' '), tracking: shipment.trackingNumber ?? '' },
    });
  }
  return shipment;
}
