import { JoinQueueDto } from "../../bookings/dto/join-queue.dto";

/** Walk-in details for an online-paid booking: the same as joining the queue. The amount is never sent by the client. */
export class StartPaymentDto extends JoinQueueDto {}
