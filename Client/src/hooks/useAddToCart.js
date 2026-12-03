import { useCallback, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import cartService from "../service/cart.service.js";
import { setCartCount } from "../stores/slices/cart.slice.js";
import { useToast } from "../context/ToastContext.jsx";

/**
 * Shared add-to-cart behaviour for listing cards and the
 * listing details page.
 *
 * Returns { addToCart, adding } where addToCart(listing)
 * guards auth, POSTs the item, refreshes the navbar badge
 * and shows a toast.
 */
export const useAddToCart = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const { showToast } = useToast();
    const user = useSelector((state) => state.auth.user);
    const [adding, setAdding] = useState(false);

    const refreshCartCount = useCallback(async () => {
        try {
            const response = await cartService.getCart();
            const items = response?.data?.items ?? [];
            dispatch(
                setCartCount(
                    items.filter((item) => item.available).length
                )
            );
        } catch {
            // badge refresh is best-effort; the item was still added
        }
    }, [dispatch]);

    const addToCart = useCallback(
        async (listing, event) => {
            if (event) {
                // The card button lives inside a router <Link>
                event.preventDefault();
                event.stopPropagation();
            }
            if (adding) return;

            if (!user?.id) {
                showToast(
                    "Please log in to add items to your cart.",
                    "info"
                );
                navigate("/login", {
                    state: { from: window.location.pathname },
                });
                return;
            }

            try {
                setAdding(true);
                await cartService.addItem(listing.id, 1);
                await refreshCartCount();
                showToast(
                    `"${listing.title}" added to your cart.`,
                    "success"
                );
            } catch (error) {
                showToast(
                    error.response?.data?.message ||
                        "Failed to add item to cart.",
                    "error"
                );
            } finally {
                setAdding(false);
            }
        },
        [adding, user?.id, navigate, showToast, refreshCartCount]
    );

    return { addToCart, adding };
};
