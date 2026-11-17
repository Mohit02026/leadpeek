import type { Finding, Ok, ReportData } from '../types'
import type { LedgerRow } from '../../lib/seoFacts'

// What the derive stage reads: the nine sections collectors fill. Everything the
// derive stage returns is a function of these and nothing else (no clock, no network).
export type Measured = Pick<ReportData, 'meta' | 'standing' | 'grids' | 'otherNames' | 'profiles' | 'backlinks' | 'volumes' | 'aiCheck' | 'website'>

// What it returns: the five derived blocks of ReportData.
export type Derived = Pick<ReportData, 'cover' | 'summary' | 'findings' | 'plan' | 'measurements'>

// A finding before ids are assigned. Ids follow rule order, so they are stable for a given input.
export type Draft = Omit<Finding, 'id'>

// A rule reads the measured sections and the focus location and returns zero or more drafts.
export type Rule = (m: Measured, focusId: string) => Draft[]

export type EvidenceRefList = Finding['evidence']
export type OtherNameItem = Ok<ReportData['otherNames']>['items'][number]
export type CityRow = Ok<ReportData['standing']>['citySearches'][number]
export type GridRow = Ok<ReportData['grids']>['grids'][number]
export type ProfileRow = Ok<ReportData['profiles']>['rows'][number]
export type Defects = Ok<ReportData['website']>['defects']
export type LedgerDraft = Omit<LedgerRow, 'id'>
