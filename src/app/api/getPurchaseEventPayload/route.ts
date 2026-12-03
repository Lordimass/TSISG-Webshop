import {type NextRequest, NextResponse} from "next/server";
import {createServiceRoleClient} from "@/lib/supabase/server.ts";
import {BasketProduct} from "@/lib";
import {getCheckoutSessionItems} from "@/lib/functions/checkoutSessionUtils.ts";
import {stripe} from "@/lib/stripe/server.ts";
import {GAItem} from "@/lib/types/ga.ts";

interface Body {
    checkoutSessionId: string;
}

export async function POST(request: NextRequest) {
    const body: Body = await request.json();

    if (!body.checkoutSessionId) return new NextResponse("Missing checkoutSessionId", {status: 400})

    const supabase = await createServiceRoleClient();

    const session = await stripe.checkout.sessions.retrieve(body.checkoutSessionId)
    const lineItems: BasketProduct[] = await getCheckoutSessionItems(
        supabase,
        body.checkoutSessionId,
    );

    // Compile payload for GA4.
    const items = lineItems.map((p) => new GAItem(p)); // Map to GA4 item format
    console.log("GAItems are:", items);
    return new NextResponse(JSON.stringify({
        debug_mode: process.env.NEXT_PUBLIC_ENVIRONMENT === "DEVELOPMENT",
        transaction_id: session.id, // Stripe Checkout Session ID is the ID of an order/transaction.
        shipping: (session.total_details?.amount_shipping ?? 0) / 100,
        tax: (session.total_details?.amount_tax ?? 0) / 100,
        value:
            ((session.amount_total ?? 0) -
                (session.shipping_cost?.amount_total ?? 0)) /
            100,
        currency: session.currency,
        items,
    }));
}