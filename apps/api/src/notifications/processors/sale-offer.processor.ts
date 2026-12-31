import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../../prisma/prisma.service';
import { DOMAIN_EVENTS } from '../../events/event.types';
import type { DomainEvent } from '../../events/event.types';
import { NotificationsService } from '../notifications.service';
import { propertyManagerIds } from '../property-managers';

/**
 * Spec 08 P1 — notifications de négociation :
 * - `SALE_OFFER_SUBMITTED` : nouvelle offre (ou contre-offre) → côté opposé.
 *   Une offre BUYER prévient le côté vente (owner) ; une contre-offre SELLER
 *   prévient l'acheteur.
 * - `SALE_OFFER_DECIDED` : décision → contrepartie (acheteur, et côté vente
 *   pour une acceptation).
 * - `SALE_OFFER_FORWARDED` : offre transmise au propriétaire par l'agent.
 */
@Injectable()
export class SaleOfferNotificationProcessor {
  private readonly logger = new Logger(SaleOfferNotificationProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @OnEvent(DOMAIN_EVENTS.SALE_OFFER_SUBMITTED)
  async handleSubmitted(
    event: DomainEvent<{
      offerId: string;
      propertyId: string;
      buyerId: string;
      price: string;
    }>,
  ): Promise<void> {
    const { offerId, buyerId, price, propertyId } = event.payload;
    if (!offerId) return;
    const offer = await this.prisma.saleOffer.findUnique({
      where: { id: offerId },
      select: {
        authorSide: true,
        property: { select: { ownerId: true, title: true } },
      },
    });
    if (!offer) {
      this.logger.warn(`SALE_OFFER_SUBMITTED ${offerId}: offer not found`);
      return;
    }

    if (offer.authorSide === 'BUYER') {
      for (const userId of await this.sellerSide(
        propertyId,
        offer.property.ownerId,
      )) {
        await this.notifications.send({
          userId,
          type: 'SALE_OFFER_RECEIVED',
          payload: {
            offerId,
            propertyTitle: offer.property.title,
            price,
            buyerUserId: buyerId,
          },
        });
      }
    } else {
      await this.notifications.send({
        userId: buyerId,
        type: 'SALE_OFFER_RECEIVED',
        payload: { offerId, propertyTitle: offer.property.title, price },
      });
    }
  }

  @OnEvent(DOMAIN_EVENTS.SALE_OFFER_DECIDED)
  async handleDecided(
    event: DomainEvent<{
      offerId: string;
      propertyId: string;
      buyerId: string;
      price: string;
      decision?: string;
    }>,
  ): Promise<void> {
    const { offerId, buyerId, price, decision, propertyId } = event.payload;
    if (!offerId) return;
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId ?? '' },
      select: { ownerId: true, title: true },
    });
    if (!property) return;

    if (decision !== 'ACCEPTED' && decision !== 'REJECTED') return;

    const offer = await this.prisma.saleOffer.findUnique({
      where: { id: offerId },
      select: { authorSide: true },
    });
    // La réponse va à celui qui avait fait la proposition.
    const recipients =
      offer?.authorSide === 'SELLER'
        ? await this.sellerSide(propertyId, property.ownerId)
        : decision === 'ACCEPTED'
          ? [buyerId, ...(property.ownerId ? [property.ownerId] : [])]
          : [buyerId];
    for (const userId of new Set(recipients)) {
      await this.notifications.send({
        userId,
        type: 'SALE_OFFER_DECIDED',
        payload: { offerId, decision, price, propertyTitle: property.title },
      });
    }
  }

  /** Propriétaire et équipe qui gère la vente. */
  private async sellerSide(
    propertyId: string,
    ownerId: string | null,
  ): Promise<string[]> {
    const managers = await propertyManagerIds(this.prisma, propertyId);
    return [...new Set([...(ownerId ? [ownerId] : []), ...managers])];
  }

  @OnEvent(DOMAIN_EVENTS.SALE_OFFER_FORWARDED)
  async handleForwarded(
    event: DomainEvent<{
      offerId: string;
      propertyId: string;
      buyerId: string;
      price: string;
    }>,
  ): Promise<void> {
    const { offerId, price, propertyId } = event.payload;
    if (!offerId) return;
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId ?? '' },
      select: { ownerId: true, title: true },
    });
    if (!property?.ownerId) return;
    await this.notifications.send({
      userId: property.ownerId,
      type: 'SALE_OFFER_FORWARDED',
      payload: { offerId, price, propertyTitle: property.title },
    });
  }
}
