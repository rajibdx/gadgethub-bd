import { CreditCard, PackageCheck, PhoneCall, Truck } from "lucide-react";
import { DELIVERY_FEES } from "@/lib/constants";
import { formatBDT } from "@/lib/format";

const FEATURES = [
  {
    icon: PhoneCall,
    title: "Works with your phone",
    body: "Every item is tagged Android, iPhone or Universal so you never second-guess compatibility.",
  },
  {
    icon: Truck,
    title: "Fast nationwide delivery",
    body: `${formatBDT(DELIVERY_FEES.inside_dhaka)} inside Dhaka, ${formatBDT(DELIVERY_FEES.outside_dhaka)} outside Dhaka.`,
  },
  {
    icon: CreditCard,
    title: "Pay your way",
    body: "Cash on Delivery, bKash, Nagad or card — whatever is easiest for you.",
  },
  {
    icon: PackageCheck,
    title: "Checked before shipping",
    body: "Every gadget is inspected and packed carefully before it leaves our hands.",
  },
];

export function WhyUs() {
  return (
    <section id="why-us" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6">
      <div className="mb-8 max-w-2xl">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Why shop with GadgetHub</h2>
        <p className="mt-2 text-zinc-500">Everything you need to know before you click “Add to Cart”.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map(({ icon: Icon, title, body }) => (
          <div key={title} className="card p-5">
            <span className="grid size-10 place-items-center rounded-xl bg-zinc-900 text-brand-400 dark:bg-brand-400 dark:text-zinc-950">
              <Icon className="size-5" aria-hidden />
            </span>
            <h3 className="mt-4 font-semibold">{title}</h3>
            <p className="mt-1.5 text-sm text-zinc-500">{body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
