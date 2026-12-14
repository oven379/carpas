/**
 * Общая с сайтом логика из `src/lib` (подключена в metro.config.js).
 * Сюда — только модули без DOM и без импортов из `src/ui` / `src/api`.
 */
export { fmtDate, fmtInt, fmtPlateFull } from '../../src/lib/format.js'
export { maintenanceDisplayPercent, maintenanceDisplayStatus } from '../../src/lib/maintenanceProgress.js'
export { carDocFileBadgeLabel, carDocHasImageThumbnail } from '../../src/lib/carDocDisplay.js'
export { resolveEffectiveMileageKm } from '../../src/lib/carMileage.js'
export { VISIT_NOTE_MAX_LEN, VISIT_TITLE_MAX_LEN, clampVisitTitle, clampVisitTitleInput } from '../../src/lib/format.js'
export { resolveVisitMileageRange, visitMileageError, visitMileageHint } from '../../src/lib/carMileage.js'
export {
  DETAILING_SERVICES,
  MAINTENANCE_SERVICES,
  OFFERED_SERVICE_MAX_LEN,
  VISIT_FORM_CHASSIS_MAINT_GROUPS,
  VISIT_FORM_ENGINE_MAINT_GROUPS,
  buildProfileGroupedForPicker,
  buildProfileGroupedForPickerByGroupTitles,
  dedupeOfferedStrings,
  visitFormBodySelectableStrings,
  visitFormMaintenanceFlatForPicker,
  visitFormRouteServiceToPayloadField,
  visitFormSearchableOptionStrings,
} from '../../src/lib/serviceCatalogs.js'
export { VISIT_MAX_PHOTOS } from '../../src/lib/uploadLimits.js'
export { splitWashDetailingServices, normalizeCarEventServices } from '../../src/lib/serviceCatalogs.js'
export { mergeStoredCareTipsToPlainText } from '../../src/lib/recommendations.js'
export { carDocDeletableByOwner } from '../../src/lib/carDocDisplay.js'
export {
  describeRuPlateValidationError,
  describeVinValidationError,
  normDigits,
  normPlateBase,
  normPlateBaseUi,
  normPlateRegion,
  normVin,
} from '../../src/lib/format.js'
export { resolveMaxVisitMileageKm } from '../../src/lib/carMileage.js'
export { mergeMakes, overrideModelsForMake, ruModelsForMake, uniqSorted } from '../../src/lib/carModels.js'
export { fetchDadataCitySuggestions } from '../../src/lib/dadataCity.js'
export { fmtDateTime } from '../../src/lib/format.js'
export { maintenanceDisplayStatus as maintenanceStatus } from '../../src/lib/maintenanceProgress.js'
export { formatPhoneRuInput, OWNER_PASSWORD_MIN_LEN } from '../../src/lib/format.js'
export { displayRuPhone } from '../../src/lib/format.js'
export { DOCS_UPLOAD_BATCH_MAX } from '../../src/lib/uploadLimits.js'
export { PHOTO_UPLOAD_HINTS_PARAGRAPH } from '../../src/lib/format.js'
export { BUSINESS_TYPES, DEFAULT_BUSINESS_TYPE, staleVisitDays } from '../../src/lib/businessTypes.js'
export { comparablePhoneDigitsRu, fmtKm } from '../../src/lib/format.js'
export { avatarPlaceholderColors, avatarPlaceholderLetter } from '../../src/lib/avatarPlaceholder.js'
export {
  VISIT_FORM_BODY_PAINT_GENERIC,
  visitFormDetailingFlatForPicker,
  visitFormPaintPartLabels,
  visitProfileDetailingList,
} from '../../src/lib/serviceCatalogs.js'
export { serviceVisitMinDate, isSameCalendarDayAsVisit, visitReadonlyFormNotice } from '../../src/lib/visitEditCalendar.js'
export { VISIT_COMMENT_EMPTY_HINT } from '../../src/lib/visitCommentCopy.js'
export { DETAILING_ITEM_SET, MAINTENANCE_ITEM_SET } from '../../src/lib/serviceCatalogs.js'
export {
  BANNER_UPLOAD_SPEC_LINE,
  DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN,
  DETAILING_WORKING_HOURS_MAX_LEN,
} from '../../src/lib/format.js'
