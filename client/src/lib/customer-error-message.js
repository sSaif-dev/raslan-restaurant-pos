const ARABIC_TEXT_PATTERN = /[\u0600-\u06ff]/

const fieldMessages = {
  Name: "اسم العميل غير صحيح. يجب أن يكون بين حرفين و100 حرف.",
  PhoneNumber: "رقم الهاتف غير صحيح. يجب أن يحتوي على أرقام فقط، من 6 إلى 11 رقمًا.",
  DeliveryZoneId: "اختر منطقة توصيل صحيحة.",
  FullAddress: "أدخل عنوان العميل.",
  Street: "أدخل عنوان العميل.",
  Home: "أدخل عنوان العميل.",
  Title: "وصف العنوان يجب ألا يزيد عن 40 حرفًا.",
  City: "اسم المدينة يجب ألا يزيد عن 100 حرف.",
  ApartmentNumber: "رقم الشقة يجب أن يكون رقمًا صحيحًا.",
  Floor: "رقم الدور يجب أن يكون رقمًا صحيحًا.",
  Notes: "ملاحظات العميل يجب ألا تزيد عن 300 حرف.",
  $: "بيانات العميل المرسلة غير صحيحة.",
}

const translateKnownMessage = (message, field) => {
  const text = String(message || "").trim()
  if (!text) return fieldMessages[field] || null
  if (ARABIC_TEXT_PATTERN.test(text)) return text

  if (/customer phone already exists|phone.+already exists|duplicate.+phone|unique.+phone/i.test(text)) {
    return "رقم الهاتف مسجل بالفعل لعميل آخر."
  }

  if (/customer name is required|name field is required|the name field is required/i.test(text)) {
    return "اسم العميل مطلوب."
  }

  if (/phone number must contain digits only|phone.+digits only/i.test(text)) {
    return "رقم الهاتف يجب أن يحتوي على أرقام فقط."
  }

  if (/phonenumber.+minimum length|phonenumber.+maximum length|field phonenumber must be a string/i.test(text)) {
    return fieldMessages.PhoneNumber
  }

  if (/delivery zone.+required|deliveryzoneid.+required/i.test(text)) {
    return "اختر منطقة التوصيل."
  }

  if (/delivery zone.+not found/i.test(text)) {
    return "منطقة التوصيل المختارة غير موجودة أو تم حذفها."
  }

  if (/customer address is required/i.test(text)) {
    return "عنوان العميل مطلوب."
  }

  if (/error occurred while adding the customer/i.test(text)) {
    return "حدث خطأ داخل السيرفر أثناء إضافة العميل. حاول مرة أخرى."
  }

  return fieldMessages[field] || null
}

const getValidationMessages = (errors) => {
  if (!errors || typeof errors !== "object") return []

  const messages = Object.entries(errors).flatMap(([field, value]) => {
    const fieldErrors = Array.isArray(value) ? value : [value]
    return fieldErrors
      .map((message) => translateKnownMessage(message, field))
      .filter(Boolean)
  })

  return [...new Set(messages)]
}

export const getAddCustomerErrorMessage = (error) => {
  if (error?.code === "ECONNABORTED") {
    return "انتهت مهلة الاتصال بالسيرفر. حاول مرة أخرى."
  }

  if (!error?.response) {
    return "تعذر الاتصال بالسيرفر. تأكد من الشبكة ثم حاول مرة أخرى."
  }

  const status = Number(error.response.status)
  const data = error.response.data
  const validationMessages = getValidationMessages(data?.errors)

  if (validationMessages.length > 0) {
    return validationMessages.join(" ")
  }

  const backendMessage = typeof data === "string"
    ? data
    : data?.message || data?.detail
  const translatedMessage = translateKnownMessage(backendMessage)

  if (translatedMessage) return translatedMessage
  if (status === 409) return "رقم الهاتف مسجل بالفعل لعميل آخر."
  if (status === 400) return "بيانات العميل غير صحيحة. راجع البيانات المدخلة وحاول مرة أخرى."
  if (status === 401) return "انتهت جلسة تسجيل الدخول. سجل الدخول مرة أخرى."
  if (status === 403) return "ليس لديك صلاحية لإضافة عميل."
  if (status === 404) return "خدمة إضافة العملاء غير متاحة حاليًا."
  if (status >= 500) return "حدث خطأ داخل السيرفر أثناء إضافة العميل. حاول مرة أخرى."

  return "تعذر إضافة العميل. حاول مرة أخرى."
}
