export {
  OMR_PAGE_WIDTH_MM,
  OMR_PAGE_HEIGHT_MM,
  OMR_FIDUCIAL_SIZE_MM,
  OMR_FIDUCIAL_ORIGIN_X_MM,
  OMR_FIDUCIAL_ORIGIN_Y_MM,
  OMR_FIDUCIAL_SPAN_X_MM,
  OMR_FIDUCIAL_SPAN_Y_MM,
  toNormalizedX,
  toNormalizedY,
  toNormalizedR,
  getQuestionOptions,
  computeOmrLayout,
  type FiducialCorner,
  type OmrFiducialMarker,
  type OmrBubbleCoord,
  type OmrWriteInBox,
  type OmrItemLayout,
  type OmrStudentNumberGrid,
  type OmrColumnHeader,
  type OmrLayoutSpec,
} from './layout';

export {
  buildOmrPdfFilename,
  generateOmrPdfBytes,
  downloadOmrSheetPdf,
  type OmrPdfOptions,
} from './pdfGenerator';

export {
  INVALID_OMR_ANSWER,
  gradeScannedAnswers,
  buildEmptyManualAnswers,
  parseManualAnswerString,
  mapNormalizedPoint,
  computeItemRowCropRect,
  analyzeOmrImageData,
  scanImageSourceToOmr,
  type OmrPoint,
  type OmrQuad,
  type OmrScanAnalysis,
  type OmrGradeResult,
  type OmrImageSource,
} from './scanner';

export {
  renderSyntheticOmrBuffer,
  generateSampleOmrImageDataUrl,
  type SyntheticOmrBufferOptions,
  type SyntheticOmrBufferResult,
  type SampleOmrImageOptions,
} from './sampleSheet';
