"use strict";
/*
 * ATTENTION: An "eval-source-map" devtool has been used.
 * This devtool is neither made for production nor for readable output files.
 * It uses "eval()" calls to create a separate source file with attached SourceMaps in the browser devtools.
 * If you are trying to read the output file, select a different devtool (https://webpack.js.org/configuration/devtool/)
 * or disable the default devtool with "devtool: false".
 * If you are looking for production-ready output files, see mode: "production" (https://webpack.js.org/configuration/mode/).
 */
(() => {
var exports = {};
exports.id = "instrumentation";
exports.ids = ["instrumentation"];
exports.modules = {

/***/ "(instrument)/./src/instrumentation.ts":
/*!********************************!*\
  !*** ./src/instrumentation.ts ***!
  \********************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

eval("__webpack_require__.r(__webpack_exports__);\n/* harmony export */ __webpack_require__.d(__webpack_exports__, {\n/* harmony export */   register: () => (/* binding */ register)\n/* harmony export */ });\nasync function register() {\n    if (false) {}\n    if (!process.env.DATABASE_URL) return;\n    try {\n        const [{ db }, { ensureDcspDemoReportsNormalized }] = await Promise.all([\n            __webpack_require__.e(/*! import() */ \"_instrument_src_lib_prisma_ts\").then(__webpack_require__.bind(__webpack_require__, /*! @/lib/prisma */ \"(instrument)/./src/lib/prisma.ts\")),\n            __webpack_require__.e(/*! import() */ \"_instrument_src_lib_demo-dcsp_ts\").then(__webpack_require__.bind(__webpack_require__, /*! @/lib/demo-dcsp */ \"(instrument)/./src/lib/demo-dcsp.ts\"))\n        ]);\n        await ensureDcspDemoReportsNormalized(db);\n    } catch (error) {\n        console.warn('VETRA instrumentation :', error instanceof Error ? error.message : error);\n    }\n}\n//# sourceURL=[module]\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiKGluc3RydW1lbnQpLy4vc3JjL2luc3RydW1lbnRhdGlvbi50cyIsIm1hcHBpbmdzIjoiOzs7O0FBQU8sZUFBZUE7SUFDcEIsSUFBSUMsS0FBcUMsRUFBRSxFQUFPO0lBQ2xELElBQUksQ0FBQ0EsUUFBUUMsR0FBRyxDQUFDRSxZQUFZLEVBQUU7SUFDL0IsSUFBSTtRQUNGLE1BQU0sQ0FBQyxFQUFFQyxFQUFFLEVBQUUsRUFBRSxFQUFFQywrQkFBK0IsRUFBRSxDQUFDLEdBQUcsTUFBTUMsUUFBUUMsR0FBRyxDQUFDO1lBQ3RFLGtMQUFzQjtZQUN0QiwyTEFBeUI7U0FDMUI7UUFDRCxNQUFNRixnQ0FBZ0NEO0lBQ3hDLEVBQUUsT0FBT0ksT0FBTztRQUNkQyxRQUFRQyxJQUFJLENBQ1YsMkJBQ0FGLGlCQUFpQkcsUUFBUUgsTUFBTUksT0FBTyxHQUFHSjtJQUU3QztBQUNGIiwic291cmNlcyI6WyIvYXBwL2FwcGxldC9zcmMvaW5zdHJ1bWVudGF0aW9uLnRzIl0sInNvdXJjZXNDb250ZW50IjpbImV4cG9ydCBhc3luYyBmdW5jdGlvbiByZWdpc3RlcigpIHtcbiAgaWYgKHByb2Nlc3MuZW52Lk5FWFRfUlVOVElNRSAhPT0gJ25vZGVqcycpIHJldHVybjtcbiAgaWYgKCFwcm9jZXNzLmVudi5EQVRBQkFTRV9VUkwpIHJldHVybjtcbiAgdHJ5IHtcbiAgICBjb25zdCBbeyBkYiB9LCB7IGVuc3VyZURjc3BEZW1vUmVwb3J0c05vcm1hbGl6ZWQgfV0gPSBhd2FpdCBQcm9taXNlLmFsbChbXG4gICAgICBpbXBvcnQoJ0AvbGliL3ByaXNtYScpLFxuICAgICAgaW1wb3J0KCdAL2xpYi9kZW1vLWRjc3AnKSxcbiAgICBdKTtcbiAgICBhd2FpdCBlbnN1cmVEY3NwRGVtb1JlcG9ydHNOb3JtYWxpemVkKGRiKTtcbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBjb25zb2xlLndhcm4oXG4gICAgICAnVkVUUkEgaW5zdHJ1bWVudGF0aW9uIDonLFxuICAgICAgZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiBlcnJvcixcbiAgICApO1xuICB9XG59XG4iXSwibmFtZXMiOlsicmVnaXN0ZXIiLCJwcm9jZXNzIiwiZW52IiwiTkVYVF9SVU5USU1FIiwiREFUQUJBU0VfVVJMIiwiZGIiLCJlbnN1cmVEY3NwRGVtb1JlcG9ydHNOb3JtYWxpemVkIiwiUHJvbWlzZSIsImFsbCIsImVycm9yIiwiY29uc29sZSIsIndhcm4iLCJFcnJvciIsIm1lc3NhZ2UiXSwiaWdub3JlTGlzdCI6W10sInNvdXJjZVJvb3QiOiIifQ==\n//# sourceURL=webpack-internal:///(instrument)/./src/instrumentation.ts\n");

/***/ }),

/***/ "@prisma/client":
/*!*********************************!*\
  !*** external "@prisma/client" ***!
  \*********************************/
/***/ ((module) => {

module.exports = require("@prisma/client");

/***/ })

};
;

// load runtime
var __webpack_require__ = require("./webpack-runtime.js");
__webpack_require__.C(exports);
var __webpack_exec__ = (moduleId) => (__webpack_require__(__webpack_require__.s = moduleId))
var __webpack_exports__ = (__webpack_exec__("(instrument)/./src/instrumentation.ts"));
module.exports = __webpack_exports__;

})();