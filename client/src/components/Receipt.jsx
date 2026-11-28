import React, { useEffect } from 'react'

export default function Receipt({ order }) {
  const handlePrint = () => {
    if (!order) return

    try {
      const printWindow = window.open('', '_blank', 'width=400,height=600')
      if (!printWindow) return

      const orderNumber = String(order.orderNumber ?? order.id ?? '—')
      const dateStr = order.createdAt
        ? new Date(order.createdAt).toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' })
        : '—'
      const timeStr = order.createdAt
        ? new Date(order.createdAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
        : '—'
      const orderTypeLabel =
        order.orderTypeId === 1 ? 'ديلفري' : order.orderTypeId === 2 ? 'تيك أواي' : order.orderTypeId === 3 ? 'صالة' : '—'

      const isDelivery = order.orderTypeId === 1
      const customerName = order.customer?.name || (order.customerId ? `#${order.customerId}` : '—')
      const customerPhone = order.customer?.phoneNumber ?? order.customer?.phone ?? '—'
      const customerAddress = order.customer?.address || ''

      const items = order.orderItems || []
      const deliveryFee = Number(order.deliveryFee) || 0
      const totalAmount = Number(order.totalAmount ?? order.total) || 0

      const itemsHtml = items
        .map((item) => {
          const addons = item.addOns || []
          const unitPrice = Number(item.unitPrice ?? item.price) || 0
          const addonsTotal = addons.reduce((s, a) => s + (Number(a.price) || 0), 0)
          const lineTotal = (unitPrice + addonsTotal) * (item.quantity || 1)
          const hasNotes = item.notes && String(item.notes).trim() !== ''
          const hasAddons = addons.length > 0
          const name = item.productName ?? item.product?.name ?? 'منتج'

          return `
            <tr>
              <td class="item-name">${name}</td>
              <td class="item-qty">${item.quantity}</td>
              <td class="item-unit">${unitPrice} ج.م</td>
              <td class="item-line">${lineTotal} ج.م</td>
            </tr>
            ${hasNotes ? `<tr><td colspan="4" class="item-notes">ملاحظات: ${item.notes}</td></tr>` : ''}
            ${
              hasAddons
                ? `<tr><td colspan="4" class="item-addons">${addons.map((a) => `${a.name} +${a.price} ج.م`).join(' | ')}</td></tr>`
                : ''
            }
          `
        })
        .join('')

      const subtotal = totalAmount - deliveryFee
      const logoUrl = `${window.location.origin}/logo.png`

      printWindow.document.write(`
        <!DOCTYPE html>
        <html dir="rtl" lang="ar">
        <head>
          <meta charset="utf-8">
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700&display=swap');
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body {
              font-family: 'Tajawal', Arial, sans-serif;
              background: #fff;
              color: #111;
              padding: 16px;
              font-size: 14px;
            }
            .r { max-width: 320px; margin: 0 auto; }
            .r .logo { display: block; margin: 0 auto 8px; max-width: 96px; max-height: 72px; width: auto; height: auto; object-fit: contain; }
            .r h1 { font-size: 18px; font-weight: 700; text-align: center; margin-bottom: 4px; }
            .r .sub { font-size: 12px; color: #444; text-align: center; margin-bottom: 12px; }
            .r hr { border: none; border-top: 1px solid #ccc; margin: 10px 0; }
            .r .row { display: flex; justify-content: space-between; margin-bottom: 4px; }
            .r .row .l { color: #555; }
            .r .row .v { font-weight: 500; }
            .r .order-num { font-size: 18px; font-weight: 700; text-align: center; margin: 8px 0 12px; color: #000; }
            table { width: 100%; border-collapse: collapse; font-size: 13px; margin: 8px 0; }
            th { text-align: right; padding: 6px 4px; border-bottom: 1px solid #ddd; font-weight: 600; color: #333; }
            td { padding: 4px; border-bottom: 1px solid #eee; }
            .item-name { font-weight: 500; }
            .item-qty { text-align: center; }
            .item-unit, .item-line { text-align: left; }
            .item-notes, .item-addons { font-size: 11px; color: #555; padding-right: 8px; }
            .totals { margin-top: 12px; padding-top: 8px; border-top: 2px solid #111; }
            .totals .row { margin-bottom: 6px; }
            .totals .total { font-size: 16px; font-weight: 700; margin-top: 6px; }
            .notes-box { margin-top: 12px; padding: 8px; background: #f5f5f5; border-radius: 4px; font-size: 12px; }
            .footer { margin-top: 16px; text-align: center; font-size: 11px; color: #666; }
            @media print { body { padding: 8px; } }
          </style>
        </head>
        <body>
          <div class="r">
            <img src="${logoUrl}" alt="مطعم رسلان" class="logo" onerror="this.style.display='none'" />
           
            <div class="sub">إيصال طلب</div>
            <hr>
            <div class="order-num">طلب #${orderNumber}</div>
            <div class="row"><span class="l">التاريخ</span><span class="v">${dateStr} ${timeStr}</span></div>
            <div class="row"><span class="l">نوع الطلب</span><span class="v">${orderTypeLabel}</span></div>
            ${isDelivery ? `
            <div class="row"><span class="l">العميل</span><span class="v">${customerName}</span></div>
            <div class="row"><span class="l">الهاتف</span><span class="v">${customerPhone}</span></div>
            ${customerAddress ? `<div class="row"><span class="l">العنوان</span><span class="v">${customerAddress}</span></div>` : ''}
            ` : ''}
            <hr>
            <table>
              <thead>
                <tr>
                  <th>الصنف</th>
                  <th>الكمية</th>
                  <th>السعر</th>
                  <th>الإجمالي</th>
                </tr>
              </thead>
              <tbody>${itemsHtml}</tbody>
            </table>
            <div class="totals">
              ${subtotal !== totalAmount ? `<div class="row"><span class="l">المجموع الفرعي</span><span class="v">${subtotal} ج.م</span></div>` : ''}
              ${deliveryFee > 0 ? `<div class="row"><span class="l">رسوم التوصيل</span><span class="v">${deliveryFee} ج.م</span></div>` : ''}
              <div class="row total"><span>الإجمالي</span><span>${totalAmount} ج.م</span></div>
            </div>
            ${order.notes && String(order.notes).trim() ? `<div class="notes-box"><strong>ملاحظات الطلب:</strong> ${order.notes}</div>` : ''}
            <div class="footer">شكراً لزيارتكم · مطعم رسلان</div>
          </div>
        </body>
        </html>
      `)

      printWindow.document.close()
      printWindow.focus()
      setTimeout(() => {
        printWindow.print()
        printWindow.close()
      }, 500)
    } catch (error) {
      console.error('Receipt print error:', error)
    }
  }

  useEffect(() => {
    if (order && Object.keys(order).length > 0) {
      const timer = setTimeout(handlePrint, 800)
      return () => clearTimeout(timer)
    }
  }, [order])

  return null
}
