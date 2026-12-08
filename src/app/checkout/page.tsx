"use client";

// NOTE: Stripe CLI will time out the key after 90 days, so if things aren't working in
// local development, try `stripe login`!

// Also need to enable forwarding webhooks for local dev, use the following:
// stripe listen --forward-to localhost:8888/api/createOrder --events checkout.session.completed
// This is done automatically by launch-dev-server.ps1

import "./global.css";
import {checkStock, createCheckoutSession, redirectIfEmptyBasket, updateShippingOptions,} from "./lib.ts";
import React, {useContext, useEffect, useMemo, useRef, useState} from "react";
import {ToastContext} from "@/lib/context/toasts.tsx";
import {LocaleContext} from "@/lib/context/locale.tsx";
import {RemoteSettingsContext} from "@/lib/context/remoteSettings.tsx";
import {createClient} from "@/lib/supabase/client.ts";
import {stripePromise} from "@/lib/stripe/client.ts";
import {trackBeginCheckoutWithBasket} from "@/lib/ga/helpers.ts";
import type {ResultAction} from "@stripe/stripe-js/dist/stripe-js/embedded-checkout";
import {CheckoutForm, CheckoutFormProvider, useCheckoutForm} from "@stripe/react-stripe-js/checkout";
import type {StripeCheckoutFormChangeEvent, StripeCheckoutFormConfirmEvent} from "@stripe/stripe-js";

export default function Page() {
    const supabase = createClient()!

    const { toast } = useContext(ToastContext);
    const { currency } = useContext(LocaleContext);
    const [canCheckout, setCanCheckout] = useState<boolean>(false);
    const siteSettings = useContext(RemoteSettingsContext);
    const analyticsTracked = useRef(false)

    useEffect(() => {
        if (!analyticsTracked.current) {
            trackBeginCheckoutWithBasket(currency);
            analyticsTracked.current = true;
        }
    }, []);

    useEffect(() => {
        /**
         * Checks whether all the items in the basket are still in stock
         * @returns true if stock is OK, false if it is not.
         */
        async function checkProductStock() {
            const discrepancies = await checkStock(supabase);

            // If there were no discrepancies
            if (discrepancies.length === 0) {
                if (!canCheckout) setCanCheckout(true);
                return true;
            }

            let err =
                "Too slow! Part of your order is now out of stock, head back to the home page to change your order, " +
                "then come back:\n";
            discrepancies.forEach((discrep) => {
                err += `We have ${discrep.stock} \"${discrep.name}\" left, you tried to order ${discrep.basketQuantity}`;
            });
            toast({ msg: err });
            if (canCheckout) setCanCheckout(false);
            return false;
        }
        checkProductStock().then();
    }, []);

    // If the user has nothing in their basket, they should not
    // be on this page and will be redirected home
    useEffect(redirectIfEmptyBasket, []);

    const clientSecret = useMemo(async () => await createCheckoutSession(currency), []);

    return <>
        {canCheckout && !siteSettings.kill_switch?.enabled && currency && !!toast ? (
            <CheckoutFormProvider
                stripe={stripePromise}
                options={{clientSecret}}
            >
                <CheckoutPage clientSecret={clientSecret}/>
            </CheckoutFormProvider>
        ) : null}
    </>;
}

function CheckoutPage({clientSecret}: {clientSecret: Promise<string>}) {
    const checkoutState = useCheckoutForm()

    const hasCompletedShippingAddress = useRef(false);

    if (checkoutState.type === 'error') {
        return <div>Error: {checkoutState.error.message}</div>;
    }

    async function onConfirm(e: StripeCheckoutFormConfirmEvent) {
        if (checkoutState.type === 'success') {
            await checkoutState.checkout.confirm({formConfirmEvent: e});
        }
    }

    async function onChange(e: StripeCheckoutFormChangeEvent): Promise<ResultAction> {
        const { value, status } = e;
        if (status.shippingAddress?.complete && !hasCompletedShippingAddress.current && checkoutState.type === "success") {
            hasCompletedShippingAddress.current = true;
            try {
                await checkoutState.checkout.runServerUpdate(async () => {
                    await updateShippingOptions(await clientSecret, value.shippingAddress!.address,);
                })
            } catch (error: any) {
                if (!(error instanceof Error)) return {type: "reject"}
                hasCompletedShippingAddress.current = false;
                return {
                    type: "reject",
                    errorMessage:
                        (error.message) ||
                        "Something went wrong, please contact us for help!",
                };
            }
            return { type: "accept" };
        } else if (!status.shippingAddress?.complete && hasCompletedShippingAddress.current) {
            hasCompletedShippingAddress.current = false;
        }
        return {type: "accept"}
    }

    return <CheckoutForm
        className={"embedded-checkout"}
        onChange={onChange}
        onLoadError={e => console.error(e.error)}
        onConfirm={onConfirm}
    />
}