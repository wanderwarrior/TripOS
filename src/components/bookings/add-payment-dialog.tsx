"use client";

import { useRef, useState, useTransition } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import type { PaymentType } from "@prisma/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatINR, toDateInputValue } from "@/lib/utils";
import { paymentTypeFor } from "@/lib/proposal-taxes";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { recordPaymentAction } from "@/server/actions/payments";
import { PAYMENT_TYPE_LABEL } from "@/lib/crm";
import { errorMessage } from "@/lib/action-error";

const TYPES: PaymentType[] = ["ADVANCE", "PARTIAL", "FINAL"];

export function AddPaymentDialog({
  bookingId,
  pendingAmount,
  paidAmount = 0,
}: {
  bookingId: string;
  pendingAmount: number;
  /** Already received, so the type can be suggested (advance / part / final). */
  paidAmount?: number;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  // A double-click lands two clicks before React re-renders the disabled
  // button; this ref blocks the second one so a receipt is never recorded twice.
  const submitting = useRef(false);

  const [type, setType] = useState<PaymentType>("ADVANCE");
  // Until the agent picks a type, it follows the amount: the full balance is
  // the final payment, the first part is the advance.
  const [typeTouched, setTypeTouched] = useState(false);
  const [amount, setAmount] = useState<number>(0);
  const [method, setMethod] = useState("");
  const [reference, setReference] = useState("");
  const [paidAt, setPaidAt] = useState<string>(() =>
    toDateInputValue()
  );

  const payable = paidAmount + pendingAmount;
  const suggestType = (a: number): PaymentType => paymentTypeFor(paidAmount, a, payable);
  const changeAmount = (a: number) => {
    setAmount(a);
    if (!typeTouched) setType(suggestType(a));
  };
  const overBy = pendingAmount > 0 && amount > pendingAmount ? amount - pendingAmount : 0;

  function reset() {
    setType("ADVANCE");
    setTypeTouched(false);
    setAmount(0);
    setMethod("");
    setReference("");
    setPaidAt(toDateInputValue());
  }

  function submit() {
    if (!amount || amount <= 0) {
      toast.error("Amount must be greater than 0");
      return;
    }
    if (submitting.current) return;
    submitting.current = true;
    startTransition(async () => {
      try {
        const receipt = await recordPaymentAction({
          bookingId,
          type,
          amount,
          method: method || null,
          reference: reference || null,
          paidAt,
        });
        if (!receipt.ok) {
          toast.error(receipt.error);
          return;
        }
        toast.success(receipt.duplicate ? "Already recorded. Balance unchanged." : "Payment recorded");
        setOpen(false);
        reset();
      } catch (e) {
        toast.error(errorMessage(e, "Couldn't record payment"));
      } finally {
        submitting.current = false;
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v && amount === 0 && pendingAmount > 0) changeAmount(pendingAmount);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="h-3.5 w-3.5" />
          Record payment
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record a payment</DialogTitle>
          <DialogDescription>
            Captures the payment and updates the booking's paid total.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select
              value={type}
              onValueChange={(v) => {
                setType(v as PaymentType);
                setTypeTouched(true);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {PAYMENT_TYPE_LABEL[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-amount">Amount (₹)</Label>
            <Input
              id="pay-amount"
              type="number"
              min={0}
              value={amount || ""}
              onChange={(e) => changeAmount(Number(e.target.value || 0))}
            />
            {pendingAmount > 0 ? (
              <p className={overBy > 0 ? "text-xs text-warn-ink" : "text-xs text-muted"}>
                {overBy > 0
                  ? `${formatINR(overBy)} more than the ${formatINR(pendingAmount)} balance due`
                  : `Balance due ${formatINR(pendingAmount)}`}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-method">Method</Label>
            <Input
              id="pay-method"
              placeholder="UPI / Card / Bank transfer"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-ref">Reference</Label>
            <Input
              id="pay-ref"
              placeholder="Transaction id"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="pay-date">Date</Label>
            <Input
              id="pay-date"
              type="date"
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button onClick={submit} disabled={isPending || amount <= 0}>
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Record
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
