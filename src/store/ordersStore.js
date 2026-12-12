import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { supabase } from '../lib/supabase';
import { usePosStore } from './posStore';

const generateId = () => typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `ord-${Date.now()}`;
const generateItemId = () => typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : undefined;

export const useOrdersStore = create(
  persist(
    (set, get) => ({
      orders: [],
      loading: false,

      fetchOrders: async () => {
        try {
          const { data, error } = await supabase
            .from('orders')
            .select('*, order_items(*)')
            .order('created_at', { ascending: false })
            .limit(100);

          if (error) {
            console.error('fetchOrders Supabase error:', error);
            return;
          }

          if (!data) return;

          const existingOrders = get().orders || [];
          const existingMap = new Map(existingOrders.map(o => [o.id, o]));
          const allProducts = usePosStore.getState().products || [];

          const mappedFromDb = data.map(o => {
            const existing = existingMap.get(o.id);
            const dbItems = (o.order_items || []).map((item, idx) => {
              const existingItem = existing?.items?.[idx];
              const prod = allProducts.find(p => p.id === item.product_id);
              return {
                id: item.id,
                productId: item.product_id || existingItem?.productId || null,
                name: existingItem?.name || prod?.name || 'Producto',
                quantity: Math.max(1, Number(item.quantity) || 1),
                price: Number(item.unit_price) || 0,
                discountAmount: existingItem?.discountAmount || 0,
                modifiers: existingItem?.modifiers || [],
                comboDetails: existingItem?.comboDetails || null,
                promotionId: existingItem?.promotionId || null,
                note: item.notes || existingItem?.note || '',
              };
            });

            const discountTotal = Number(o.discount) || 0;
            if (
              discountTotal > 0 &&
              dbItems.length > 0 &&
              dbItems.every(it => !it.discountAmount)
            ) {
              dbItems[0] = {
                ...dbItems[0],
                discountAmount: discountTotal / (dbItems[0].quantity || 1),
              };
            }

            const items = dbItems.length > 0 ? dbItems : (existing?.items || []);
            const isPaid = Boolean(o.payment_method);

            return {
              ...(existing || {}),
              id: o.id,
              type: o.type || existing?.type || (o.table_number ? 'local' : 'takeaway'),
              tableNumber: o.table_number || existing?.tableNumber || '',
              customerName: o.customer_name || existing?.customerName || '',
              status: o.status || existing?.status || 'pending',
              paymentStatus: isPaid ? 'paid' : 'unpaid',
              paymentMethod: o.payment_method || null,
              payments: existing?.payments?.length
                ? existing.payments
                : (isPaid ? [{ method: o.payment_method, amount: Number(o.amount_tendered ?? o.total) || 0 }] : []),
              createdAt: o.created_at || existing?.createdAt || new Date().toISOString(),
              totals: {
                ...(existing?.totals || {}),
                subtotal: Number(o.subtotal) || 0,
                netTotal: Number(o.subtotal) || 0,
                tax: Number(o.tax) || 0,
                impoconsumo: Number(o.tax) || 0,
                discount: discountTotal,
                totalDiscounts: discountTotal,
                total: Number(o.total) || 0,
                grandTotal: Number(o.total) || 0,
              },
              items,
            };
          });

          const dbIds = new Set(mappedFromDb.map(o => o.id));
          const localOnly = existingOrders.filter(o => !dbIds.has(o.id));
          set({ orders: [...mappedFromDb, ...localOnly] });
        } catch (err) {
          console.error('fetchOrders catch:', err);
        }
      },

      saveOrder: async (orderData, totals, payments = []) => {
        let savedOrder;
        const isExisting = orderData.id && get().orders.some(o => o.id === orderData.id);
        const paymentStatus = payments.length > 0 ? 'paid' : 'unpaid';
        const now = new Date().toISOString();
        const orderId = orderData.id || generateId();
        
        if (isExisting) {
          const updatedOrders = get().orders.map(o => {
            if (o.id === orderData.id) {
              const isNowPaid = payments.length > 0;
              const newStatus = (isNowPaid && o.status === 'ready') ? 'delivered' : o.status;

              savedOrder = {
                ...o,
                ...orderData,
                totals,
                payments: isNowPaid ? payments : o.payments,
                paymentStatus: isNowPaid ? 'paid' : o.paymentStatus,
                status: newStatus,
                updatedAt: now
              };
              return savedOrder;
            }
            return o;
          });
          set({ orders: updatedOrders });
        } else {
          savedOrder = {
            ...orderData,
            id: orderId,
            createdAt: now,
            status: 'pending',
            paymentStatus,
            totals,
            payments,
            updatedAt: now,
          };
          set((s) => ({ orders: [savedOrder, ...s.orders] }));
        }

        // Sincronizar en segundo plano con Supabase
        try {
          const orderPayload = {
            id: orderId,
            table_number: orderData.tableNumber ? String(orderData.tableNumber) : null,
            customer_name: orderData.customerName || null,
            status: savedOrder.status || 'pending',
            payment_method: payments[0]?.method || null,
            subtotal: totals?.netTotal ?? totals?.subtotal ?? 0,
            tax: totals?.impoconsumo ?? totals?.tax ?? 0,
            discount: totals?.totalDiscounts ?? totals?.discount ?? 0,
            total: totals?.grandTotal ?? totals?.total ?? 0,
            amount_tendered: payments[0]?.amount ?? null,
          };

          const { error: ordErr } = await supabase
            .from('orders')
            .upsert([orderPayload]);

          if (ordErr) console.error('Supabase saveOrder error:', ordErr);

          // Guardar o actualizar items de la orden en Supabase
          if (!ordErr && orderData.items && orderData.items.length > 0) {
            if (isExisting) {
              const { error: delErr } = await supabase
                .from('order_items')
                .delete()
                .eq('order_id', orderId);
              if (delErr) console.error('Supabase delete order_items error:', delErr);
            }

            const itemsPayload = orderData.items.map(item => ({
              id: generateItemId(),
              order_id: orderId,
              product_id: item.productId && item.productId.length > 20 ? item.productId : null,
              quantity: Math.max(1, Number(item.quantity) || 1),
              unit_price: Number(item.price) || 0,
              subtotal: (Number(item.price) || 0) * (Number(item.quantity) || 1),
              notes: item.note || null,
            }));

            const { error: itemsErr } = await supabase.from('order_items').insert(itemsPayload);
            if (itemsErr) console.error('Supabase insert order_items error:', itemsErr);
          }
        } catch (err) {
          console.error('saveOrder Supabase sync error:', err);
        }

        return savedOrder;
      },

      updateStatus: async (orderId, status) => {
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId ? { ...o, status, updatedAt: new Date().toISOString() } : o
          ),
        }));

        try {
          await supabase.from('orders').update({ status }).eq('id', orderId);
        } catch (err) {
          console.error('updateStatus Supabase error:', err);
        }
      },

      cancelOrder: async (orderId) => {
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId
              ? { ...o, status: 'cancelled', updatedAt: new Date().toISOString() }
              : o
          ),
        }));

        try {
          await supabase.from('orders').update({ status: 'cancelled' }).eq('id', orderId);
        } catch (err) {
          console.error('cancelOrder Supabase error:', err);
        }
      },

      getActiveOrders: () => {
        return get().orders.filter(
          (o) => !['delivered', 'cancelled'].includes(o.status)
        );
      },

      getTodaysOrders: () => {
        const today = new Date().toISOString().split('T')[0];
        return get().orders.filter((o) => o.createdAt.startsWith(today));
      },

      getOrdersByDateRange: (startDate, endDate) => {
        return get().orders.filter((o) => {
          const d = o.createdAt.split('T')[0];
          return d >= startDate && d <= endDate;
        });
      },
    }),
    { name: 'paladar-orders-v2' }
  )
);
