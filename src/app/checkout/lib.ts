import {Basket, type StockDiscrepency} from "@/lib";
import type {SupabaseClient} from "@supabase/supabase-js";
import type {Currency} from "dinero.js";
import {getGAClientId, getGASessionId} from "@/lib/ga/ga.ts";
import type {CheckoutFormAddress} from "@stripe/stripe-js";
import {redirect} from "next/navigation";

export function redirectIfEmptyBasket() {
  const basketString: string | null = localStorage.getItem("basket");
  if (
    !basketString ||
    basketString == '{"basket":[]}' ||
    basketString == "{}"
  ) {
    redirect("/");
  }
}
/**
 * Creates a Stripe Checkout Session.
 * @return The client secret for the created checkout session.
 */
export async function createCheckoutSession(currency: Currency): Promise<string> {
  // Construct parameters for request to createCheckoutSession
  const prices = await fetchStripePrices();
  const basketString = localStorage.getItem("basket");
  const gaClientID = getGAClientId();
  const gaSessionID = await getGASessionId(process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID!);
  const response = await fetch("api/createCheckoutSession", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      stripe_line_items: prices,
      basket: JSON.parse(basketString ? basketString : "{\"products\":[]}"),
      origin: window.location.origin,
      gaClientID,
      gaSessionID,
      // Stripe uses the location to determine currency automatically, so we pass the location instead of currency.
      currency,
    }),
  });
  if (response.ok) {
    const body = await response.json();
    return body.client_secret;
  } else {
    console.error("Something went wrong when fetching client secret ", await response.text());
    return ""
  }
}

export async function updateShippingOptions(
    clientSecret: string,
    address: CheckoutFormAddress,
) {
  const resp = await fetch(
    window.location.origin + "/api/getShippingOptions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientSecret, address }),
    },
  );
  if (resp.type === "error") {
    throw new Error(await resp.text())
  }
  return resp;
}

export async function fetchStripePrices(): Promise<{ price: string; quantity: number }[]> {
  const resp = await fetch(window.location.origin + "/api/getStripePrices", {
    method: "POST",
    headers: {"Content-Type": "application/json" },
    body: JSON.stringify({basket: Basket.getBasket()})
  })
  return resp.json();
}

/**
 * Find discrepencies between the basket quantities and fresh stock numbers from the database.
 */
export async function checkStock(supabase: SupabaseClient) {
  const prods = Basket.getBasket().products;

  // Fetch up-to-date data from Supabase.
  const { data, error } = await supabase
    .from("products")
    .select("sku, stock")
    .in(
      "sku",
      prods.map((prod) => prod.sku),
    );
  if (error) {
    throw error;
  } else if (!data) {
    throw Error("No data returned when checking product stock");
  } else if (data.length != prods.length) {
    throw Error(
      "Unable to find some products on the database when checking product stock",
    );
  }

  // Find discrepencies
  const discrepencies: StockDiscrepency[] = [];
  data.forEach((supaProd) => {
    // Find matching productInBasket.
    // Using `foreach` instead of `filter` here since there should only be one match.
    prods.forEach((prod) => {
      if (prod.sku != supaProd.sku) return;

      // Calculate stock diff, if there is some, report it
      const diff = prod.basketQuantity - supaProd.stock;
      if (diff > 0) {
        discrepencies.push({
          sku: prod.sku,
          stock: supaProd.stock,
          basketQuantity: prod.basketQuantity,
          name: prod.name,
        });
      }
    });
  });
  return discrepencies;
}
