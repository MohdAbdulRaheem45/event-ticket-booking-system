import { Router, type RequestHandler } from 'express';
import type { BookingController } from '../controllers/booking.controller';
import type { EventController } from '../controllers/event.controller';

export function createEventRouter(
  controller: EventController,
  bookingController: BookingController,
  authenticate: RequestHandler,
  requireAdmin: RequestHandler
): Router {
  const router = Router();

  router.use(authenticate);

  router.get('/', controller.list);
  router.get('/search', controller.search);
  router.post('/:id/book', bookingController.book);

  router.post('/', requireAdmin, controller.create);
  router.put('/:id', requireAdmin, controller.update);
  router.delete('/:id', requireAdmin, controller.remove);
  router.post('/:id/add-seats', requireAdmin, controller.addSeats);

  return router;
}
