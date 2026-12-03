import Stripe from "stripe";
import {BasketProduct} from "@/lib";
import {getCheckoutSessionItems} from "@/lib/functions/checkoutSessionUtils.ts";
import type {SupabaseClient} from "@supabase/supabase-js";
import {createServiceRoleClient} from "@/lib/supabase/server.ts";

export default async function handleCheckoutSessionCompleted(
    event: Stripe.CheckoutSessionCompletedEvent,
) {
    const supabase = await createServiceRoleClient();
    const lineItems: BasketProduct[] = await getCheckoutSessionItems(
        supabase,
        event.data.object.id,
    );

    const errors = [];
    for (let action of [
        () => updateStock(supabase, lineItems),
        () => createRMOrder(event.data.object, lineItems),
    ]) {
        try {
            await action();
        } catch (e) {
            if (e instanceof AggregateError) {
                console.error(e.message);
                e.errors.forEach((error) => errors.push(error));
            } else {
                errors.push(e);
            }
        }
    }
    if (errors.length > 0) {
        throw new AggregateError(errors);
    }

    console.log("ORDER PLACED");
}

async function updateStock(supabase: SupabaseClient, products: BasketProduct[]) {
    for (const p of products) {
        const {error} = await supabase
            .from("products")
            .update({stock: Math.max(p.stock - p.basketQuantity, 0)})
            .eq("sku", p.sku);
        if (error) {
            console.error(error);
        }
    }
}

/**
 * Creates an order on the Royal Mail Click & Drop API:
 * https://business.parcel.royalmail.com/
 * @param session The checkout session associated with the order.
 * @param prods The products with ordered quantities associated with the order.
 */
async function createRMOrder(
    session: Stripe.Checkout.Session,
    prods: BasketProduct[],
) {
    if (process.env.NEXT_PUBLIC_ENVIRONMENT !== "PRODUCTION") return;

    const royalMailKey = process.env.ROYAL_MAIL_KEY;
    if (!royalMailKey) throw new Error("No Royal Mail API Key Found");

    // Create RM Order
    let subtotal = 0;
    let orderWeight = 0;
    prods.forEach((p) => {
        subtotal += p.price;
        orderWeight += (p.weight as number) ?? 1;
    });
    const orderReference = session.id.slice(0, 40); // API max order ref length is 40
    const packageFormat = calculatePackageFormat(prods, orderWeight);
    const response = await fetch(
        "https://api.parcel.royalmail.com/api/v1/orders",
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${royalMailKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                items: [
                    // There will only ever be one order submitted at a time through this.
                    {
                        // https://api.parcel.royalmail.com/#tag/Orders/operation/CreateOrdersAsync
                        orderReference: orderReference,
                        recipient: {
                            address: {
                                fullName: session.customer_details?.name,
                                addressLine1: session.customer_details?.address?.line1,
                                addressLine2: session.customer_details?.address?.line2,
                                city: session.customer_details?.address?.city,
                                postcode: session.customer_details?.address?.postal_code,
                                countryCode: session.customer_details?.address?.country,
                            },
                            emailAddress: session.customer_details?.email,
                            phoneNumber: session.customer_details?.phone,
                        },
                        packages: [
                            {
                                weightInGrams: orderWeight ?? 1,
                                packageFormatIdentifier: packageFormat,
                                contents: prods.map((prod) => {
                                    return {
                                        name: prod.name,
                                        SKU: prod.sku,
                                        quantity: prod.basketQuantity,
                                        unitValue: prod.price / (prod.basketQuantity * 1.2), // Excluding tax for customs
                                        unitWeightInGrams: prod.metadata.weight ?? 1,
                                        customsDescription: prod.metadata.customs_description,
                                        originCountryCode: prod.metadata.origin_country_code,
                                        customsDeclarationCategory: "saleOfGoods",
                                    };
                                }),
                            },
                        ],
                        orderDate: new Date().toISOString(),
                        subtotal: subtotal,
                        shippingCostCharged: session.shipping_cost?.amount_total,
                        total: session.amount_total,
                        orderTax: session.total_details?.amount_tax,
                    },
                ],
            }),
        },
    );

    const respBody = (await response.json()) as any;
    if (respBody.errorsCount > 0) {
        throw new AggregateError(
            respBody.failedOrders[0].errors,
            "Something went wrong when recording order to Royal Mail:",
        );
    }
}

/**
 * Calculates what type of parcel to use, currently only small or medium
 * since these are seemingly the only options on RM Click & Drop.
 * @param prods The products in the order
 * @param weight The total weight of the order
 * @returns Either "mediumParcel" or "smallParcel"
 */
function calculatePackageFormat(prods: BasketProduct[], weight: number) {
    if (weight > 2000) return "mediumParcel";

    for (let i = 0; i < prods.length; i++) {
        // Check for overrides
        const item = prods[i];
        if (item.metadata.package_type_override == "mediumParcel") return "mediumParcel";
    }
    return "smallParcel";
}