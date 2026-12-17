import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import {
  ARCHIVES_PAR_COMPTE,
  DOCUMENTS_PAR_COMPTE,
  Limiteur,
  type Regle,
} from '../../common/limiteur';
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

  canActivate(context: ExecutionContext): Promise<boolean> {
    return compterOuRefuser(
      this.limiteur,
      DOCUMENTS_PAR_COMPTE,
      context,
      'Trop de documents demandés',
    );
  }
}

/** Les archives des fiches d'un compte : cinq par heure (ADR-0419). */
@Injectable()
export class LimiteDesArchives implements CanActivate {
  constructor(@Inject(Limiteur) private readonly limiteur: Limiteur) {}

  canActivate(context: ExecutionContext): Promise<boolean> {
    return compterOuRefuser(
      this.limiteur,
      ARCHIVES_PAR_COMPTE,
      context,
      'Trop d’archives demandées',
    );
  }
}

/** Compte la demande du compte ; au-delà de la règle, 429 et le délai d'attente. */
async function compterOuRefuser(
  limiteur: Limiteur,
  regle: Regle,
  context: ExecutionContext,
  titre: string,
): Promise<boolean> {
  const http = context.switchToHttp();
  const req = http.getRequest<AuthenticatedRequest>();
  const verdict = await limiteur.compter(regle, req.sessionUser.userId);
  if (verdict.bloque) {
    http.getResponse<Response>().setHeader('Retry-After', String(verdict.reessayerDans));
    problem(
      429,
      'campagne.trop_de_documents',
      titre,
      `Réessayez dans ${Math.ceil(verdict.reessayerDans / 60)} min.`,
    );
  }
  return true;
}
