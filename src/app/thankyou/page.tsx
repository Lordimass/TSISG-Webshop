"use client"

import "./ThankYou.css";
import {useEffect} from "react";
import {sendGAEvent} from "@next/third-parties/google";

const ORDER_CONFIRMED_GIF: string =
    "https://iumlpfiybqlkwoscrjzt.supabase.co/storage/v1/object/public/other-assets//order-confirmed.gif";

export default function Page() {
    useEffect(() => {
        triggerGA4PurchaseEvent().then(() => {
            localStorage.removeItem("basket");
            window.dispatchEvent(new CustomEvent("basketUpdate"));
        })
    }, [])

    return (<div className={"thanks-page"}>
            <div className="thanks-box neon-border">
                <div className="thanks-top">
                    <div className="order-confirmed-gif-container">
                        <img id="order-confirmed-gif" src={ORDER_CONFIRMED_GIF}/>
                    </div>
                </div>
                <div className="thanks-bottom">
                    <h1>Thank You So Much!</h1>
                    <p>
                        Your order has been placed! You'll receive a confirmation email soon
                        and your items will arrive in a few days!
                    </p>

                    <button className="btn btn-primary" id="go-home" onClick={goHome}>
                        Go Home
                    </button>
                </div>
            </div>
        </div>
    );
}

async function triggerGA4PurchaseEvent() {
    const ga4MeasurementId = process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID
    if (!ga4MeasurementId) {
        console.error("No NEXT_PUBLIC_GA4_MEASUREMENT_ID! Failed to trigger purchase event");
        return;
    }

    const checkoutSessionId = new URLSearchParams(window.location.search).get("session_id");
    if (!checkoutSessionId) {
        console.error("No checkout session id! Failed to trigger purchase event");
        return;
    }

    const resp = await fetch("/api/getPurchaseEventPayload", {
        method: "POST",
        body: JSON.stringify({checkoutSessionId})
    })
    if (!resp.ok) {
        console.error("Failed to build purchase event payload: " + await resp.text());
        return;
    }
    const payload = await resp.json();
    console.log(payload);
    sendGAEvent("event", "purchase", payload);
}

function goHome() {
    window.location.href = "/";
}
