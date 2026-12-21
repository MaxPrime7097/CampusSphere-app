import * as motion from "motion/react-client"
import type { Variants } from "motion/react"
import type { CSSProperties } from "react"

export type CardData = [string, number, number][]

interface ScrollTriggeredProps {
    cardData: CardData
}

interface CardProps {
    imageUrl: string
    i: number
}

function Card({ imageUrl, i }: CardProps) {
    return (
        <motion.div
            className={`card-container-${i}`}
            style={cardContainer}
            initial="offscreen"
            whileInView="onscreen"
            viewport={{ amount: 0.2, once: false }}
        >
            <motion.div style={card} variants={cardVariants} className="card">
                <img src={imageUrl} alt="" style={cardImage} loading="lazy" />
            </motion.div>
        </motion.div>
    )
}

export default function ScrollTriggered({ cardData }: ScrollTriggeredProps) {
    return (
        <div style={container}>
            {cardData.map(([imageUrl], i) => (
                <Card i={i} imageUrl={imageUrl} key={imageUrl} />
            ))}
        </div>
    )
}

const cardVariants: Variants = {
    offscreen: {
        y: 56,
        scale: 0.96,
        opacity: 0.25,
    },
    onscreen: {
        y: 0,
        scale: 1,
        opacity: 1,
        transition: {
            type: "spring",
            bounce: 0.22,
            duration: 0.8,
        },
    },
}

const container: CSSProperties = {
    margin: "0 auto",
    maxWidth: 380,
    width: "100%",
    position: "relative",
}

const cardContainer: CSSProperties = {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    padding: "4px 0",
}

const card: CSSProperties = {
    position: "relative",
    zIndex: 1,
    width: "min(340px, 100%)",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    background: "transparent",
    border: "none",
    boxShadow: "none",
    borderRadius: 0,
    transformOrigin: "center center",
    overflow: "visible",
    padding: 0,
}

const cardImage: CSSProperties = {
    width: "100%",
    height: "auto",
    display: "block",
    userSelect: "none",
}
