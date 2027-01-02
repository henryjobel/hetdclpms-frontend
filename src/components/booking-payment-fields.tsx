import { useState } from "react";
import BankNameInput from "./bank-name-input";

const field = "mt-1 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2";

export function bookingPayment(form: HTMLFormElement) {
  const fields = new FormData(form);
  if (fields.get("paymentMethod") !== "CHEQUE") return { paymentMethod: "CASH" };
  return {
    paymentMethod: "CHEQUE", chequeNo: fields.get("chequeNo"),
    issuingBank: fields.get("issuingBank"), chequeDate: fields.get("chequeDate"),
  };
}

export function BookingPaymentFields({ disabled }: { disabled: boolean }) {
  const [method, setMethod] = useState("CASH");
  return (
    <fieldset disabled={disabled} className="col-span-full grid gap-3 sm:grid-cols-2">
      <label className="font-medium">Payment method
        <select name="paymentMethod" value={method} onChange={e => setMethod(e.target.value)} className={field}>
          <option value="CASH">Cash</option><option value="CHEQUE">Cheque</option>
        </select>
      </label>
      {method === "CHEQUE" && <>
        <label className="font-medium">Cheque number
          <input name="chequeNo" required maxLength={80} className={field} />
        </label>
        <label className="font-medium">Issuing bank
          <BankNameInput name="issuingBank" required className={field} />
        </label>
        <label className="font-medium">Cheque date
          <input name="chequeDate" type="date" required className={field} />
        </label>
      </>}
    </fieldset>
  );
}
