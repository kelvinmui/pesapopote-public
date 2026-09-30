import { NextResponse } from "next/server";

import { checkStellarTestnetConnectivity } from "@/src/server/stellar/network";

export async function GET(): Promise<NextResponse> {
  try {
    const health = await checkStellarTestnetConnectivity();
    return NextResponse.json(health);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown Stellar failure";
    return NextResponse.json(
      { status: "unreachable", message },
      { status: 503 },
    );
  }
}
