import {EU, SHIPPING_COUNTRIES, type ShippingOptionGroups, UK} from "@/lib";
import type {CheckoutFormAddress} from "@stripe/stripe-js";
import {stripe} from "@/lib/stripe/server.ts";
import Stripe from "stripe";
import {type NextRequest, NextResponse} from "next/server";

interface Body {
    clientSecret: string;
    address: CheckoutFormAddress;
}

const rateNames: ShippingOptionGroups = JSON.parse(
    process.env.NEXT_PUBLIC_SHIPPING_RATES ?? "{}",
) as ShippingOptionGroups;


/**
 * Returns a list of shipping options that are available based on the
 * location of the customer.
 * @see Body
 */
export async function POST(request: NextRequest) {
    // Validate request
    const contentType = request.headers.get("Content-Type");
    if (contentType !== "application/json") {
        console.error(
            `'Content-Type' of request was not 'application/json', instead, it was: ${contentType}`,
        );
        return new NextResponse("'Content-Type' must be 'application/json'", {
            status: 400,
        });
    } else if (!request.body) {
        console.error("Request did not have a body");
        return new NextResponse("No body supplied", {status: 400});
    }
    const body = (await request.json()) as Body;
    console.log("Got body for client secret:", body.clientSecret)
    const country = body.address.country!;
    if (!SHIPPING_COUNTRIES.includes(country)) {
        console.log("Cannot ship to " + country);
        return new NextResponse("Sorry! We can't ship to this location...", {
            status: 400,
        });
    }

    // Get checkout sessions half an hour either side of now. We'll try to find the right one from the client secret.
    const sessions = await stripe.checkout.sessions.list({created: {
        gt: Math.floor(Date.now()/1000)-1800
    }})
    console.log("Found " + sessions.data.length + " sessions from the last half an hour to check.")
    let checkoutId: string | undefined = undefined;
    for (let session of sessions.data) {
        if (session.client_secret == body.clientSecret) checkoutId = session.id;
    }
    if (!checkoutId) return new NextResponse(
        "Couldn't find a session associated with that client secret in the last 30minutes", {status: 400})
    console.log("Got Checkout ID:", checkoutId)

    if (await handleShipToSelf(body, checkoutId)) {
        return new NextResponse(JSON.stringify(["shr_1TSZ2SC1fpGB30NPV21ktaKg"]));
    }

    let applicableRateNames = rateNames.world;
    if (UK.includes(country)) applicableRateNames = rateNames.uk;
    else if (EU.includes(country)) applicableRateNames = rateNames.eu;

    console.log("Applicable rate names are:", applicableRateNames)

    if (!applicableRateNames || applicableRateNames.length == 0) return new NextResponse(
        "The server has no configured rates for this region. Please contact us for help at support@thisshopissogay.com!", {status: 500}
    )

    // Fetch list of active shipping rates
    const rates = await stripe.shippingRates.list({active: true});

    // Find rates with descriptions in the applicable array
    const applicableRates = rates.data
        .filter((r) => applicableRateNames.includes(r.display_name || ""))
        .slice(0, 5); // Max 5 rates

    console.log("Applicable rates are:", applicableRates)

    const applicableOptions = applicableRates.map((rate) => {
        return {shipping_rate: rate.id};
    });
    await stripe.checkout.sessions.update(checkoutId, {
        shipping_options: applicableOptions as Stripe.Emptyable<any[]>,
    });

    return new NextResponse(JSON.stringify(applicableRates));
}

/**
 * Handle the case where the address entered is our own address, in which case, make the shipping free. If this is used
 * by a customer they will never receive their package because we won't have their address, so it cannot be exploited
 * to dodge the shipping fee.
 */
async function handleShipToSelf(body: Body, checkoutId: string): Promise<boolean> {
    const address = body.address;
    if (
        !(
            address.line1 == "16 Parliament Street" &&
            address.city == "York" &&
            address.postal_code == "YO1 8SG"
        )
    ) {
        return false;
    }
    await stripe.checkout.sessions.update(checkoutId, {
        shipping_options: [
            {shipping_rate: "shr_1TSZ2SC1fpGB30NPV21ktaKg"},
        ] as Stripe.Emptyable<any[]>,
    });
    return true;
}
