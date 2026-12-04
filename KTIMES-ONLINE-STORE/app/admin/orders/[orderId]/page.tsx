import OrderDetailsPage from "../../../../components/admin/OrderDetailsPage";

interface OrderRouteProps {
  params: Promise<{ orderId: string }>;
}

export default async function OrderRoute({ params }: OrderRouteProps) {
  const { orderId } = await params;
  return <OrderDetailsPage orderId={orderId} />;
}
