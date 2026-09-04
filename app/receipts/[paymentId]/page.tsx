import { PiReceipt } from "@/components/pi-receipt";

export default async function ReceiptPage({ params }: { params: Promise<{ paymentId: string }> }) {
  const { paymentId } = await params;
  return <PiReceipt paymentId={paymentId} />;
}
