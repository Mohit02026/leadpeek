import { lazy, type ComponentType } from 'react'
import type { PageData } from '../components/LandingPage'

type TemplateComponent = ComponentType<{ data: PageData }>

export const BESPOKE_TEMPLATES: Record<string, TemplateComponent> = {
  'plumber-cinematic': lazy(() => import('./plumber/Cinematic')) as TemplateComponent,
  'plumber-dynamic': lazy(() => import('./plumber/Dynamic')) as TemplateComponent,
  'plumber-refined': lazy(() => import('./plumber/Refined')) as TemplateComponent,

  'electrician-cinematic': lazy(() => import('./electrician/Cinematic')) as TemplateComponent,
  'electrician-dynamic': lazy(() => import('./electrician/Dynamic')) as TemplateComponent,
  'electrician-refined': lazy(() => import('./electrician/Refined')) as TemplateComponent,

  'hvac-cinematic': lazy(() => import('./hvac/Cinematic')) as TemplateComponent,
  'hvac-dynamic': lazy(() => import('./hvac/Dynamic')) as TemplateComponent,
  'hvac-refined': lazy(() => import('./hvac/Refined')) as TemplateComponent,

  'roofer-cinematic': lazy(() => import('./roofer/Cinematic')) as TemplateComponent,
  'roofer-dynamic': lazy(() => import('./roofer/Dynamic')) as TemplateComponent,
  'roofer-refined': lazy(() => import('./roofer/Refined')) as TemplateComponent,

  'painter-cinematic': lazy(() => import('./painter/Cinematic')) as TemplateComponent,
  'painter-dynamic': lazy(() => import('./painter/Dynamic')) as TemplateComponent,
  'painter-refined': lazy(() => import('./painter/Refined')) as TemplateComponent,

  'landscaper-cinematic': lazy(() => import('./landscaper/Cinematic')) as TemplateComponent,
  'landscaper-dynamic': lazy(() => import('./landscaper/Dynamic')) as TemplateComponent,
  'landscaper-refined': lazy(() => import('./landscaper/Refined')) as TemplateComponent,

  'pest-control-cinematic': lazy(() => import('./pest-control/Cinematic')) as TemplateComponent,
  'pest-control-dynamic': lazy(() => import('./pest-control/Dynamic')) as TemplateComponent,
  'pest-control-refined': lazy(() => import('./pest-control/Refined')) as TemplateComponent,

  'dentist-cinematic': lazy(() => import('./dentist/Cinematic')) as TemplateComponent,
  'dentist-dynamic': lazy(() => import('./dentist/Dynamic')) as TemplateComponent,
  'dentist-refined': lazy(() => import('./dentist/Refined')) as TemplateComponent,

  'chiropractor-cinematic': lazy(() => import('./chiropractor/Cinematic')) as TemplateComponent,
  'chiropractor-dynamic': lazy(() => import('./chiropractor/Dynamic')) as TemplateComponent,
  'chiropractor-refined': lazy(() => import('./chiropractor/Refined')) as TemplateComponent,

  'physical-therapist-cinematic': lazy(() => import('./physical-therapist/Cinematic')) as TemplateComponent,
  'physical-therapist-dynamic': lazy(() => import('./physical-therapist/Dynamic')) as TemplateComponent,
  'physical-therapist-refined': lazy(() => import('./physical-therapist/Refined')) as TemplateComponent,

  'optometrist-cinematic': lazy(() => import('./optometrist/Cinematic')) as TemplateComponent,
  'optometrist-dynamic': lazy(() => import('./optometrist/Dynamic')) as TemplateComponent,
  'optometrist-refined': lazy(() => import('./optometrist/Refined')) as TemplateComponent,

  'massage-therapist-cinematic': lazy(() => import('./massage-therapist/Cinematic')) as TemplateComponent,
  'massage-therapist-dynamic': lazy(() => import('./massage-therapist/Dynamic')) as TemplateComponent,
  'massage-therapist-refined': lazy(() => import('./massage-therapist/Refined')) as TemplateComponent,

  'accountant-cinematic': lazy(() => import('./accountant/Cinematic')) as TemplateComponent,
  'accountant-dynamic': lazy(() => import('./accountant/Dynamic')) as TemplateComponent,
  'accountant-refined': lazy(() => import('./accountant/Refined')) as TemplateComponent,

  'lawyer-cinematic': lazy(() => import('./lawyer/Cinematic')) as TemplateComponent,
  'lawyer-dynamic': lazy(() => import('./lawyer/Dynamic')) as TemplateComponent,
  'lawyer-refined': lazy(() => import('./lawyer/Refined')) as TemplateComponent,

  'insurance-agent-cinematic': lazy(() => import('./insurance-agent/Cinematic')) as TemplateComponent,
  'insurance-agent-dynamic': lazy(() => import('./insurance-agent/Dynamic')) as TemplateComponent,
  'insurance-agent-refined': lazy(() => import('./insurance-agent/Refined')) as TemplateComponent,

  'financial-advisor-cinematic': lazy(() => import('./financial-advisor/Cinematic')) as TemplateComponent,
  'financial-advisor-dynamic': lazy(() => import('./financial-advisor/Dynamic')) as TemplateComponent,
  'financial-advisor-refined': lazy(() => import('./financial-advisor/Refined')) as TemplateComponent,

  'real-estate-agent-cinematic': lazy(() => import('./real-estate-agent/Cinematic')) as TemplateComponent,
  'real-estate-agent-dynamic': lazy(() => import('./real-estate-agent/Dynamic')) as TemplateComponent,
  'real-estate-agent-refined': lazy(() => import('./real-estate-agent/Refined')) as TemplateComponent,

  'auto-repair-cinematic': lazy(() => import('./auto-repair/Cinematic')) as TemplateComponent,
  'auto-repair-dynamic': lazy(() => import('./auto-repair/Dynamic')) as TemplateComponent,
  'auto-repair-refined': lazy(() => import('./auto-repair/Refined')) as TemplateComponent,

  'auto-body-shop-cinematic': lazy(() => import('./auto-body-shop/Cinematic')) as TemplateComponent,
  'auto-body-shop-dynamic': lazy(() => import('./auto-body-shop/Dynamic')) as TemplateComponent,
  'auto-body-shop-refined': lazy(() => import('./auto-body-shop/Refined')) as TemplateComponent,

  'car-detailing-cinematic': lazy(() => import('./car-detailing/Cinematic')) as TemplateComponent,
  'car-detailing-dynamic': lazy(() => import('./car-detailing/Dynamic')) as TemplateComponent,
  'car-detailing-refined': lazy(() => import('./car-detailing/Refined')) as TemplateComponent,

  'tire-shop-cinematic': lazy(() => import('./tire-shop/Cinematic')) as TemplateComponent,
  'tire-shop-dynamic': lazy(() => import('./tire-shop/Dynamic')) as TemplateComponent,
  'tire-shop-refined': lazy(() => import('./tire-shop/Refined')) as TemplateComponent,

  'hair-salon-cinematic': lazy(() => import('./hair-salon/Cinematic')) as TemplateComponent,
  'hair-salon-dynamic': lazy(() => import('./hair-salon/Dynamic')) as TemplateComponent,
  'hair-salon-refined': lazy(() => import('./hair-salon/Refined')) as TemplateComponent,

  'nail-salon-cinematic': lazy(() => import('./nail-salon/Cinematic')) as TemplateComponent,
  'nail-salon-dynamic': lazy(() => import('./nail-salon/Dynamic')) as TemplateComponent,
  'nail-salon-refined': lazy(() => import('./nail-salon/Refined')) as TemplateComponent,

  'spa-cinematic': lazy(() => import('./spa/Cinematic')) as TemplateComponent,
  'spa-dynamic': lazy(() => import('./spa/Dynamic')) as TemplateComponent,
  'spa-refined': lazy(() => import('./spa/Refined')) as TemplateComponent,

  'esthetician-cinematic': lazy(() => import('./esthetician/Cinematic')) as TemplateComponent,
  'esthetician-dynamic': lazy(() => import('./esthetician/Dynamic')) as TemplateComponent,
  'esthetician-refined': lazy(() => import('./esthetician/Refined')) as TemplateComponent,

  'dog-groomer-cinematic': lazy(() => import('./dog-groomer/Cinematic')) as TemplateComponent,
  'dog-groomer-dynamic': lazy(() => import('./dog-groomer/Dynamic')) as TemplateComponent,
  'dog-groomer-refined': lazy(() => import('./dog-groomer/Refined')) as TemplateComponent,

  'veterinarian-cinematic': lazy(() => import('./veterinarian/Cinematic')) as TemplateComponent,
  'veterinarian-dynamic': lazy(() => import('./veterinarian/Dynamic')) as TemplateComponent,
  'veterinarian-refined': lazy(() => import('./veterinarian/Refined')) as TemplateComponent,

  'pet-boarding-cinematic': lazy(() => import('./pet-boarding/Cinematic')) as TemplateComponent,
  'pet-boarding-dynamic': lazy(() => import('./pet-boarding/Dynamic')) as TemplateComponent,
  'pet-boarding-refined': lazy(() => import('./pet-boarding/Refined')) as TemplateComponent,

  'dog-training-cinematic': lazy(() => import('./dog-training/Cinematic')) as TemplateComponent,
  'dog-training-dynamic': lazy(() => import('./dog-training/Dynamic')) as TemplateComponent,
  'dog-training-refined': lazy(() => import('./dog-training/Refined')) as TemplateComponent,

  'photographer-cinematic': lazy(() => import('./photographer/Cinematic')) as TemplateComponent,
  'photographer-dynamic': lazy(() => import('./photographer/Dynamic')) as TemplateComponent,
  'photographer-refined': lazy(() => import('./photographer/Refined')) as TemplateComponent,

  'videographer-cinematic': lazy(() => import('./videographer/Cinematic')) as TemplateComponent,
  'videographer-dynamic': lazy(() => import('./videographer/Dynamic')) as TemplateComponent,
  'videographer-refined': lazy(() => import('./videographer/Refined')) as TemplateComponent,

  'caterer-cinematic': lazy(() => import('./caterer/Cinematic')) as TemplateComponent,
  'caterer-dynamic': lazy(() => import('./caterer/Dynamic')) as TemplateComponent,
  'caterer-refined': lazy(() => import('./caterer/Refined')) as TemplateComponent,

  'event-planner-cinematic': lazy(() => import('./event-planner/Cinematic')) as TemplateComponent,
  'event-planner-dynamic': lazy(() => import('./event-planner/Dynamic')) as TemplateComponent,
  'event-planner-refined': lazy(() => import('./event-planner/Refined')) as TemplateComponent,

  'personal-trainer-cinematic': lazy(() => import('./personal-trainer/Cinematic')) as TemplateComponent,
  'personal-trainer-dynamic': lazy(() => import('./personal-trainer/Dynamic')) as TemplateComponent,
  'personal-trainer-refined': lazy(() => import('./personal-trainer/Refined')) as TemplateComponent,

  'yoga-studio-cinematic': lazy(() => import('./yoga-studio/Cinematic')) as TemplateComponent,
  'yoga-studio-dynamic': lazy(() => import('./yoga-studio/Dynamic')) as TemplateComponent,
  'yoga-studio-refined': lazy(() => import('./yoga-studio/Refined')) as TemplateComponent,

  'dance-studio-cinematic': lazy(() => import('./dance-studio/Cinematic')) as TemplateComponent,
  'dance-studio-dynamic': lazy(() => import('./dance-studio/Dynamic')) as TemplateComponent,
  'dance-studio-refined': lazy(() => import('./dance-studio/Refined')) as TemplateComponent,

  'music-teacher-cinematic': lazy(() => import('./music-teacher/Cinematic')) as TemplateComponent,
  'music-teacher-dynamic': lazy(() => import('./music-teacher/Dynamic')) as TemplateComponent,
  'music-teacher-refined': lazy(() => import('./music-teacher/Refined')) as TemplateComponent,

  'tutor-cinematic': lazy(() => import('./tutor/Cinematic')) as TemplateComponent,
  'tutor-dynamic': lazy(() => import('./tutor/Dynamic')) as TemplateComponent,
  'tutor-refined': lazy(() => import('./tutor/Refined')) as TemplateComponent,

  'general-contractor-cinematic': lazy(() => import('./general-contractor/Cinematic')) as TemplateComponent,
  'general-contractor-dynamic': lazy(() => import('./general-contractor/Dynamic')) as TemplateComponent,
  'general-contractor-refined': lazy(() => import('./general-contractor/Refined')) as TemplateComponent,

  'remodeler-cinematic': lazy(() => import('./remodeler/Cinematic')) as TemplateComponent,
  'remodeler-dynamic': lazy(() => import('./remodeler/Dynamic')) as TemplateComponent,
  'remodeler-refined': lazy(() => import('./remodeler/Refined')) as TemplateComponent,

  'interior-designer-cinematic': lazy(() => import('./interior-designer/Cinematic')) as TemplateComponent,
  'interior-designer-dynamic': lazy(() => import('./interior-designer/Dynamic')) as TemplateComponent,
  'interior-designer-refined': lazy(() => import('./interior-designer/Refined')) as TemplateComponent,

  'house-cleaning-cinematic': lazy(() => import('./house-cleaning/Cinematic')) as TemplateComponent,
  'house-cleaning-dynamic': lazy(() => import('./house-cleaning/Dynamic')) as TemplateComponent,
  'house-cleaning-refined': lazy(() => import('./house-cleaning/Refined')) as TemplateComponent,

  // ─── General / on-demand templates — one-off custom builds, not part of the
  // per-business-type rotation above. See GENERAL_TEMPLATES in data/templates.ts.
  'general-spa-light-themed': lazy(() => import('./general/SpaLightThemed')) as TemplateComponent,
  'general-spa-champagne-confetti': lazy(() => import('./general/SpaChampagneConfetti')) as TemplateComponent,
  'general-spa-golden-hour': lazy(() => import('./general/SpaGoldenHour')) as TemplateComponent,
  'general-dog-training-k9-standard': lazy(() => import('./general/DogTrainingK9Standard')) as TemplateComponent,

  // ─── One-off real-client deploys — NOT in GENERAL_TEMPLATES, not shown in
  // any picker. Registered here only so a lead's page_content can reference
  // the template_id directly and deploy it.
  'wallace-k9-training': lazy(() => import('./general/WallaceK9Training')) as TemplateComponent,
}
