import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { DOCUMENTS_PAR_COMPTE, Limiteur } from '../../common/limiteur';
import { problem } from '../../common/problem';
import type { AuthenticatedRequest } from '../auth/session.guard';

/**
 * Les fiches en PDF et le classeur de la synthèse d'un compte : cent vingt
 * par dix minutes (ADR-0393). Un document se dessine d'un seul tenant, sans
 * rendre la main au serveur : un compte qui en demandait des centaines à la
 * suite le faisait attendre à tout le monde.
 */
@Injectable()
export class LimiteDesDocuments implements CanActivate {
  constructor(@Inject(Limiteur) private readonly limiteur: Limiteur) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<AuthenticatedRequest>();
    const verdict = await this.limiteur.compter(DOCUMENTS_PAR_COMPTE, req.sessionUser.userId);
    if (verdict.bloque) {
      http.getResponse<Response>().setHeader('Retry-After', String(verdict.reessayerDans));
      problem(
        429,
        'campagne.trop_de_documents',
        'Trop de documents demandés',
        `Réessayez dans ${Math.ceil(verdict.reessayerDans / 60)} min.`,
      );
    }
    return true;
  }
}
