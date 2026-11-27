import { nativeBillingStub } from "./NativeBillingStub";
import type { IBillingService } from "./types";

export const BillingManager: IBillingService = nativeBillingStub;
