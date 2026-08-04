import {
    GuidancePattern,
    GuidancePatternAttributes,
    GuidancePatternGuidancePatternExtensionEnum,
    GuidancePatternGuidancePatternPropagationDirectionEnum,
    GuidancePatternGuidancePatternTypeEnum
} from "../baseEntities"
import { TAGS } from "../baseEntities/constants"
import { registerEntityClass } from "../classRegistry"
import { ISOXMLManager } from "../ISOXMLManager"
import { Entity, XMLElement } from "../types"
import {
    lineString as turfLineString,
    MultiLineString as TurfMultiLineString,
} from "@turf/helpers"
import destination from "@turf/destination"
import bearing from "@turf/bearing"
import distance from "@turf/distance"
import lineOffset from "@turf/line-offset"
import { ExtendedLineString } from "./LineString"
import { ExtendedPolygon } from "./Polygon"

const NUM_SWATHS_UNBOUND = 50

export class ExtendedGuidancePattern extends GuidancePattern {
    public tag = TAGS.GuidancePattern

    constructor(attributes: GuidancePatternAttributes, isoxmlManager: ISOXMLManager) {
        super(attributes, isoxmlManager)
    }

    static async fromXML(xml: XMLElement, isoxmlManager: ISOXMLManager, internalId: string): Promise<Entity> {
        const entity = await GuidancePattern
            .fromXML(xml, isoxmlManager, internalId, ExtendedGuidancePattern) as ExtendedGuidancePattern

        const lineStringsLength = entity.attributes.LineString?.length
        if (lineStringsLength != 1) {
            isoxmlManager.addWarning(
                `[${internalId}] GuidancePattern should contain one LineString element (has ${lineStringsLength})`
            )
            return entity
        }

        const lineString = entity.attributes.LineString.at(0)
        const points = lineString.attributes.Point ?? []
        const type = entity.attributes.GuidancePatternType

        const assureNumPoints = (minAmount) => {
            if (points.length < minAmount) {
                isoxmlManager.addWarning(`\
                    [${internalId}] GuidancePattern of type ${type} \
                    requires at least ${minAmount} point(s) in its LineString \
                    (has {${points.length} point(s))`)
            }
        }

        switch (type) {
            case GuidancePatternGuidancePatternTypeEnum.AB:
            case GuidancePatternGuidancePatternTypeEnum.Curve:
            case GuidancePatternGuidancePatternTypeEnum.Spiral:
                assureNumPoints(2)
                break
            case GuidancePatternGuidancePatternTypeEnum.A:
                if (entity.attributes.GuidancePatternHeading == undefined) {
                    isoxmlManager.addWarning(
                        `[${internalId}] GuidancePattern of type A+ is invalid without a heading defined`
                    )
                }
                assureNumPoints(1)
                break
            case GuidancePatternGuidancePatternTypeEnum.Pivot:
                assureNumPoints(1)
                break
            default:
                break
        }

        return entity
    }

    static toGeoJSON(guidancePattern: GuidancePattern): TurfMultiLineString {
        // ensure AB, A+ or Curve type
        const type = guidancePattern.attributes.GuidancePatternType
        if (![
            GuidancePatternGuidancePatternTypeEnum.A,
            GuidancePatternGuidancePatternTypeEnum.AB,
            GuidancePatternGuidancePatternTypeEnum.Curve
        ].includes(type)) {
            throw new Error('GeoJSON for GuidancePatterns of Type Pivot or Spiral are not supported yet')
        }

        // create initial line string for reference
        const lineString = guidancePattern.attributes.LineString.at(0) as ExtendedLineString
        const coords = lineString.toCoordinatesArray()


        // initialize result geoJSON
        const geoJSON: TurfMultiLineString = {
            type: 'MultiLineString',
            coordinates: [coords]
        }

        // GuidancePattern type A+: create second reference point
        if (type === GuidancePatternGuidancePatternTypeEnum.A) {
            const heading = guidancePattern.attributes.GuidancePatternHeading
            if (heading == undefined) {
                throw new Error('Can not generate GeoJSON: GuidancePattern of type A+ requires a heading defined.')
            }

            const headingToBearing = (heading: number): number => {
                const normalized = ((heading % 360) + 360) % 360
                return normalized > 180 ? normalized - 360 : normalized
            }

            const pointA = coords[0]
            const pointB = destination(pointA, 1, headingToBearing(heading), {units: 'meters'}).geometry.coordinates
            geoJSON.coordinates = [[pointA, pointB]]
        }

        const swathWidth = lineString.attributes.LineStringWidth
        if (swathWidth == undefined) {
            throw new Error("Can not generate GeoJSON: GuidancePattern requires a swathe width (defined in LineString)")
        }

        // extend line
        const extension = guidancePattern.attributes.GuidancePatternExtension
        const extendBoth =
            extension == undefined ||
            extension === GuidancePatternGuidancePatternExtensionEnum.FromBothFirstAndLastPoint
        const extendFromFirst =
            extendBoth ||
            extension === GuidancePatternGuidancePatternExtensionEnum.FromFirstPointAOnly
        const extendFromLast =
            extendBoth ||
            extension === GuidancePatternGuidancePatternExtensionEnum.FromLastPointBOnly

        const boundaryPolygon = ExtendedPolygon.toGeoJSON(guidancePattern.attributes.BoundaryPolygon)
        const coordinates = geoJSON.coordinates[0]
        let boundaryCorners: number[][]
        if (boundaryPolygon) {
            const [minX, minY, maxX, maxY] = boundaryPolygon.bbox
            boundaryCorners = [
                [minX, minY],
                [minX, maxY],
                [maxX, minY],
                [maxX, maxY]
            ]
        }
        const extendedPoint = (previousPoint: number[], endpoint: number[]): number[] => {
            const extensionDistance = boundaryPolygon
                ? Math.max(...boundaryCorners.map(corner =>
                    distance(endpoint, corner, {units: 'meters'})
                )) * 1.01
                : NUM_SWATHS_UNBOUND * swathWidth / 1000
            return destination(endpoint, extensionDistance, bearing(previousPoint, endpoint), {
                units: 'meters'
            }).geometry.coordinates
        }

        if (extendFromFirst) {
            coordinates.unshift(extendedPoint(coordinates[1], coordinates[0]))
        }
        if (extendFromLast) {
            const last = coordinates.length - 1
            coordinates.push(extendedPoint(coordinates[last - 1], coordinates[last]))
        }

        // propagate left/right by swath width
        const propDirection = guidancePattern.attributes.GuidancePatternPropagationDirection
        const numSwathsLeft = guidancePattern.attributes.NumberOfSwathsLeft ?? NUM_SWATHS_UNBOUND
        const numSwathsRight = guidancePattern.attributes.NumberOfSwathsRight ?? NUM_SWATHS_UNBOUND
        const propBoth =
            propDirection == undefined ||
            propDirection === GuidancePatternGuidancePatternPropagationDirectionEnum.BothDirections
        const propLeft =
            propBoth ||
            propDirection === GuidancePatternGuidancePatternPropagationDirectionEnum.LeftDirectionOnly
        const propRight =
            propBoth ||
            propDirection === GuidancePatternGuidancePatternPropagationDirectionEnum.RightDirectionOnly

        const referenceLine = turfLineString(geoJSON.coordinates[0])
        const propagateRefLine = (factor: number, amount: number) => {
            for (let i = 0; i < amount; ++i) {
                const newLineString = lineOffset(
                    referenceLine,
                    factor * (i + 1) * swathWidth,
                    { units: 'millimeters' }
                )
                geoJSON.coordinates.push(newLineString.geometry.coordinates)
            }
        }
        if (propLeft)  propagateRefLine( 1, numSwathsLeft)
        if (propRight) propagateRefLine(-1, numSwathsRight)

        if (boundaryPolygon) {
            geoJSON.coordinates = ExtendedPolygon.clipLinesAtBoundary(geoJSON, boundaryPolygon).coordinates
        }
        return geoJSON
    }
}

registerEntityClass('main', TAGS.GuidancePattern, ExtendedGuidancePattern)
