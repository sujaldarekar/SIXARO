
import math


class VirtualBat:

    def __init__(self):

        self.center = None
        self.angle = 0.0
        self.length = 0.0

        self.endpoint_a = None
        self.endpoint_b = None

        self.active = False

    def update(self, geometry):

        if geometry is None:
            self.active = False
            return

        self.center = geometry["center"]
        self.angle = geometry["angle"]
        self.length = geometry["length"]

        self.endpoint_a = geometry["endpoint_a"]
        self.endpoint_b = geometry["endpoint_b"]

        self.active = True

    def get_endpoints(self):

        if not self.active:
            return None

        return (
            self.endpoint_a,
            self.endpoint_b
        )

    def get_data(self):

        if not self.active:
            return None

        return {
            "center": self.center,
            "angle": self.angle,
            "length": self.length,
            "endpoint_a": self.endpoint_a,
            "endpoint_b": self.endpoint_b
        }

    def reset(self):

        self.center = None
        self.angle = 0.0
        self.length = 0.0

        self.endpoint_a = None
        self.endpoint_b = None

        self.active = False
