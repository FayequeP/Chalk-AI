import { getNeonAuth } from "@/lib/neon-auth-server";

type AuthRouteContext = {
  params: Promise<{
    path: string[];
  }>;
};

function handler() {
  return getNeonAuth().handler();
}

export async function GET(request: Request, context: AuthRouteContext) {
  return handler().GET(request, context);
}

export async function POST(request: Request, context: AuthRouteContext) {
  return handler().POST(request, context);
}

export async function PUT(request: Request, context: AuthRouteContext) {
  return handler().PUT(request, context);
}

export async function DELETE(request: Request, context: AuthRouteContext) {
  return handler().DELETE(request, context);
}

export async function PATCH(request: Request, context: AuthRouteContext) {
  return handler().PATCH(request, context);
}
